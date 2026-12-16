# Troubleshooting

[中文](../zh-CN/TROUBLESHOOTING.md) · [Return Address Card](../../README.en.md)

Run `bash scripts/status.sh demo` first, or production for the server. Never share raw logs or configuration.

| Setting or symptom | Guidance |
|---|---|
| Docker | Check daemon, Compose version and build logs |
| Port | Change APP_PORT and APP_ORIGIN together and recreate |
| PostgreSQL | Check health, database, role and password |
| Cookie | Use localhost consistently or trusted HTTPS |
| 403 | Check exact Origin, scheme and port |
| 422 | Shorten input, check area code, extension and glyphs |
| Font | Check OTF, OFL and Sharp architecture |
| 502 | Check app, socket path, group and directory traversal |
| 429 | Wait for the rate window; verify proxy overwrites X-Real-IP |
| Card | Check both original keys against backup |
| PG_PASSWORD | Existing volumes retain passwords. Update role via psql \password and sync config |
| Apple Silicon | Run npm ci on target platform, never copy native modules |
| WSL2 | Use Linux paths, LF endings and check mount permissions |

Docker Desktop on macOS may return EINVAL for socket chown/chmod on shared folders. Deploy on Linux. Use demo locally or the [isolated rehearsal](TESTING.md); do not relax socket permissions.
