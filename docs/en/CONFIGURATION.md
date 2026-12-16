# Configuration

[中文](../zh-CN/CONFIGURATION.md) · [Return Address Card](../../README.en.md)

The example is not runnable. Each mode uses its own .env.demo, .env.development or .env.production, mode 0600. Repeated init keeps existing settings. Preserve keys. Keep mappings, development URL and Vite target aligned. Rerun start after edits, not just restart.

| Setting or symptom | Guidance |
|---|---|
| APP_MODE | demo / development / production; pinned in container |
| APP_VERSION · APP_IMAGE | Backup version 1.0.1; distinct local image per mode |
| APP_ORIGIN · APP_PORT | Exact origin, no trailing slash; local 18766/18767; production HTTPS ignores port setting |
| ADMIN_USERNAME | String 123 by default, max 128 |
| ADMIN_PASSWORD | Local 123; production 16–1024 letters, digits or `_.,:@%+=!?/-`; common placeholders rejected |
| POSTGRES_DB · POSTGRES_USER | return_address / return_app; choose before first boot only |
| PG_PASSWORD · PG_ROOT_PASSWORD | Independent random hex passwords for app and bootstrap roles |
| DATABASE_URL | Generated for development; Compose builds from DB settings using db host |
| APP_SECRET | 32 random bytes in hex for digests and session signing |
| CARD_ENCRYPTION_KEY | Separate 32-byte key in 64 hex characters |
| STATIC_DIR | web/dist locally; /app/web/dist in image |
| SOCKET_PATH · SOCKET_GID | Image pins /run/rac/app.sock; default group 33 must match the proxy |
| TZ | Asia/Shanghai; timezone-aware DB timestamps |
| BACKUP_KEY_FILE | Shell override: absolute path of independent backup key |
