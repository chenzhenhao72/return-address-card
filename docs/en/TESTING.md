# Tests and acceptance

[中文](../zh-CN/TESTING.md) · [Return Address Card](../../README.en.md)

Use a disposable clean Git checkout with Chrome and Docker. Integration tests write demo records and the clipboard. The server suite creates temporary PostgreSQL.

```bash
node -v
npm -v
docker compose version
npm ci --prefix web
npm ci --prefix server
npm ci --prefix render
```



```bash
bash qa/run.sh
```



```bash
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```



```bash
node qa/batch.mjs
node qa/browser.mjs
node qa/release.mjs
```

Batch requires no existing cards; it issues, copies and revokes 1000. Browser checks actual login and downloads. On a separate fresh demo run `node qa/browser.mjs --capture` for masked screenshots. Add --dev with both development servers running. Release checks need Git. Also rehearse restore, restart and extraction.

## Isolated production-mode rehearsal

Run `bash qa/production.sh` at the Git root. Uses only HEAD, disposable settings, a self-signed certificate and a random port. Removes only rehearsal resources and temporary volumes. Linux uses the host run directory; macOS uses a Linux named volume. This checks local TLS and proxy routing, not real DNS or certificate renewal.
