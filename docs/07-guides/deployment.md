# Deployment

## Server

The server is a stateless container. Build and run:

```
cd server
docker build -t cue-server .
docker run -d -p 8000:8000 --env-file .env --name cue-server cue-server
```

Production checklist:
- [ ] Put it behind HTTPS (a reverse proxy or the platform's load balancer); the container speaks
      plain HTTP and trusts proxy headers.
- [ ] Set a fixed `TOKEN_SECRET`, so devices stay registered across restarts.
- [ ] Pass keys as environment variables or platform secrets, never in the image.
- [ ] One instance only while the rate limit is in memory; use Redis before scaling out.
- [ ] Add a per-IP limit on `POST /v1/device`.
- [ ] Health check: `GET /health` → `{"ok": true}`.
- [ ] Set the production URL in `electron/api.cjs` (`PROD_URL`) before building the installer.

## Desktop installer

```
npm run dist
```

This type-checks and builds the renderer, builds `sidecar.exe` with PyInstaller, and runs
electron-builder. The NSIS installer is written to `release/`. `npm run dist:dir` builds an
unpacked folder instead, for quick checks.

Packaged layout: the app in `resources/app.asar`, the helper in `resources/sidecar.exe`.

## Updates

`electron-updater` checks GitHub Releases (`build.publish` in `package.json`). Publish a release
with the installer and `latest.yml`; installed copies find it from Settings → Check now.

## Code signing

Not done yet. Without a certificate, Windows SmartScreen warns on first install. A signed build is
also required for UIAccess, which would let Cue draw above the Start menu and other shell UI.
