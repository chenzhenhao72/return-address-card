# Local setup and hot reload

[中文](../zh-CN/LOCAL_SETUP.md) · [Return Address Card](../../README.en.md)

## Docker demo



```bash
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```

[Home](http://localhost:18766) · [Admin](http://localhost:18766/admin) · [Health](http://localhost:18766/healthz)

Loopback only. For a different port initialize with `bash scripts/init.sh demo --port 18768`. Use localhost, not the IP. On WSL2 use the Linux filesystem, LF endings and Docker Desktop integration.

## Node.js 24 + PostgreSQL 16

Use a clean shell without inherited configuration: Node gives existing variables priority.

```bash
node -v
npm -v
docker compose version
npm ci --prefix web
npm ci --prefix server
npm ci --prefix render
```



```bash
bash scripts/init.sh development
```



```bash
docker compose --env-file .env.development -p return-address-dev -f compose.dev.yml up -d db --wait
```



```bash
npm run build --prefix web
node --env-file=.env.development server/index.mjs
```

Visit http://localhost:18767/admin (123 / 123). PostgreSQL listens only on 127.0.0.1:15432. For backend reload replace the last command with:

```bash
node --watch --env-file=.env.development server/index.mjs
```

Start Vite in another terminal:

```bash
npm run dev --prefix web
```

Open http://localhost:5173/admin . Vite forwards /api and /healthz to port 18767 with the page Origin. Only development accepts 5173 additionally. Stop both Node processes with Ctrl+C, then run `bash scripts/stop.sh development`.

## Local HTTPS

If the browser drops Secure cookies, issue a localhost certificate from a locally trusted test CA. Terminate TLS on a loopback-only Nginx listener at 127.0.0.1:18443 and forward to http://127.0.0.1:18766 preserving Origin. Set APP_ORIGIN in .env.demo to https://localhost:18443, rerun start.sh demo and visit that URL only. Keep Secure enabled.
