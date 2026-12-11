'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT || 8080);
const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function send(socket, payload) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function cleanup(socket) {
  const roomCode = socket.roomCode;
  if (!roomCode || !rooms.has(roomCode)) return;
  const room = rooms.get(roomCode);
  if (room.host === socket) {
    send(room.guest, { type: 'peer_left', reason: 'host_disconnected' });
    if (room.guest && room.guest.readyState === WebSocket.OPEN) room.guest.close(1000, 'Host left');
    rooms.delete(roomCode);
  } else if (room.guest === socket) {
    room.guest = null;
    send(room.host, { type: 'peer_left', reason: 'guest_disconnected' });
    if (!room.host || room.host.readyState !== WebSocket.OPEN) rooms.delete(roomCode);
  }
  socket.roomCode = null;
  socket.role = null;
}

const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, service: 'razmnameh-room-relay', rooms: rooms.size }));
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('Not found');
});

const wss = new WebSocket.Server({ server, maxPayload: 128 * 1024 });

wss.on('connection', (socket) => {
  socket.roomCode = null;
  socket.role = null;
  socket.lastMessageAt = 0;
  socket.messageCount = 0;
  socket.rateWindowAt = Date.now();

  socket.on('message', (buffer) => {
    let msg;
    try { msg = JSON.parse(buffer.toString('utf8')); }
    catch { send(socket, { type: 'error', message: 'Invalid message.' }); return; }
    if (!msg || typeof msg.type !== 'string') return;

    const now = Date.now();
    if (now - socket.rateWindowAt > 1000) {
      socket.rateWindowAt = now;
      socket.messageCount = 0;
    }
    socket.messageCount += 1;
    if (socket.messageCount > 35) {
      send(socket, { type: 'error', message: 'Too many messages.' });
      socket.close(1008, 'Rate limit');
      return;
    }

    if (msg.type === 'create') {
      if (socket.roomCode) { send(socket, { type: 'error', message: 'Already in a room.' }); return; }
      const code = makeCode();
      rooms.set(code, { host: socket, guest: null, started: false, createdAt: now });
      socket.roomCode = code;
      socket.role = 'host';
      send(socket, { type: 'created', room: code });
      return;
    }

    if (msg.type === 'join') {
      if (socket.roomCode) { send(socket, { type: 'error', message: 'Already in a room.' }); return; }
      const code = String(msg.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const room = rooms.get(code);
      if (!room || room.started || room.guest) { send(socket, { type: 'error', message: 'Room not found or already full.' }); return; }
      room.guest = socket;
      socket.roomCode = code;
      socket.role = 'guest';
      send(socket, { type: 'joined', room: code });
      send(room.host, { type: 'peer_joined' });
      return;
    }

    if (msg.type === 'leave') {
      cleanup(socket);
      return;
    }

    const code = socket.roomCode;
    const room = code ? rooms.get(code) : null;
    if (!room) { send(socket, { type: 'error', message: 'You are not in a room.' }); return; }

    if (msg.type === 'start') {
      if (socket.role !== 'host' || !room.guest) return;
      room.started = true;
      send(room.guest, { type: 'start' });
      return;
    }
    if (msg.type === 'action') {
      if (socket.role !== 'guest' || !room.started || !msg.data || typeof msg.data !== 'object') return;
      send(room.host, { type: 'action', from: 'guest', data: msg.data });
      return;
    }
    if (msg.type === 'snapshot') {
      if (socket.role !== 'host' || !room.started || !msg.data || typeof msg.data !== 'object') return;
      send(room.guest, { type: 'snapshot', data: msg.data });
      return;
    }
  });

  socket.on('close', () => cleanup(socket));
  socket.on('error', () => cleanup(socket));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Razmnameh relay listening on :${PORT}`);
});
