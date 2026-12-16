# 升级与回滚

[English](../en/UPGRADE.md) · [Return Address Card](../../README.md)

保留项目路径、卷、配置、备份密钥。在旧版本运行时先完成[备份演练](BACKUP_RESTORE.md)。核对迁移兼容性，把新版本源码放到原目录，保留环境和本地数据，更新 APP_VERSION 和 APP_IMAGE 标签：

```bash
bash scripts/upgrade.sh production
bash scripts/status.sh production
```

脚本再次备份、标记当前镜像为 previous、构建并检查健康。失败时，只有旧代码兼容当前表结构才执行：

```bash
bash scripts/rollback.sh production
```

仅替换应用，数据库不会降级。回滚只保留一代；再次 start 会重建当前源码，先恢复对应源码及配置。破坏性迁移需匹配旧源码及升级前数据库备份。
