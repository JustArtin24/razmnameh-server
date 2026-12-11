RAZMNAMEH MULTIPLAYER SERVER - DEPLOY PACKAGE

This folder contains only the multiplayer relay server. It is separate from the game website.

EASIEST DEPLOY PATH (requires accounts on GitHub and Render):
1. Create a NEW empty repository on GitHub.
2. Use Add file > Upload files.
3. Upload ALL FOUR files from this folder: Dockerfile, package.json, render.yaml, server.js.
4. Commit the upload.
5. In Render, choose New > Blueprint (or deploy the repository as a Docker web service) and connect that GitHub repository.
6. Render reads render.yaml and creates the web service. Wait until it reports Live.
7. Copy the service's public HTTPS hostname. In the game's Multiplayer server field, use the same hostname with wss:// instead of https://. Example: https://example.onrender.com becomes wss://example.onrender.com
8. Test the HTTPS health page by opening https://YOUR-HOST/health. It should show JSON with ok:true.

IMPORTANT:
- Keep all four files in the repository root, not inside another folder.
- The game website and this multiplayer server are two separate deployments.
- Do not use 127.0.0.1 for your friend's connection. That address only points to each player's own computer.
- The free host may sleep when idle; the first connection can take time.
- This package does not contain the game website export.
