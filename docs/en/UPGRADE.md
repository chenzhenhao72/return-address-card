# Upgrades and rollback

[中文](../zh-CN/UPGRADE.md) · [Return Address Card](../../README.en.md)

Keep the same path, volumes, config and backup key. [Rehearse recovery](BACKUP_RESTORE.md) before changes. Check migrations, update source in place without replacing local state, and set APP_VERSION and APP_IMAGE for the new build:

```bash
bash scripts/upgrade.sh production
bash scripts/status.sh production
```

This takes another backup, tags the running image as previous, builds and checks health. Only if the earlier app supports the current schema:

```bash
bash scripts/rollback.sh production
```

This changes only the app. One previous image is retained. Restore matching source and config before another start rebuilds it. Incompatible migrations require the earlier source and pre-upgrade database.
