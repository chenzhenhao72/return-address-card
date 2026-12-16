# Backup and restore

[中文](../zh-CN/BACKUP_RESTORE.md) · [Return Address Card](../../README.en.md)

Compose demo / production only. Store private/production.key separately offline; after moving it set BACKUP_KEY_FILE to the absolute path. Preserve the matching .env.production separately, especially APP_SECRET and CARD_ENCRYPTION_KEY. Without them historical codes may not validate or decrypt. Never distribute keys with backups.

```bash
file=$(bash scripts/backup.sh production)
bash scripts/restore.sh --dry-run --file "$file"
```

[pg_dump -Fc](https://www.postgresql.org/docs/16/app-pgdump.html) is bundled with version, migrations and recovery notes under AES-256-GCM. Allow disk space for private plaintext staging and inspect after power loss. The drill authenticates before pg_restore into a disposable database, checks tables, counts, decryption, digests, state and lifetime, then drops it. An empty DB cannot prove key matching. Add --mode demo for renamed demo files.

Quiesce writes, rehearse, check version compatibility and use only trusted backups. On another host restore matching settings and keys first, then start an empty stack and rehearse.

```bash
bash scripts/restore.sh --mode production --target return_address --file "$file"
```

Enter return-address-prod then RESTORE return_address. The script stops the app, backs up current data, swaps databases transactionally and starts the app. Keep rac_previous_ until health, site copy, codes and sessions are verified. Inspect database names before retrying a failure.
