# 备份与恢复

[English](../en/BACKUP_RESTORE.md) · [Return Address Card](../../README.md)

仅适用 Compose demo / production。将 private/production.key 单独保存到受限离线位置；转移后用 BACKUP_KEY_FILE 指向绝对路径。另行保存匹配的 .env.production，尤其 APP_SECRET 与 CARD_ENCRYPTION_KEY，丢失将影响历史卡验证或解密。备份目录和密钥不可一起公开。


```bash
file=$(bash scripts/backup.sh production)
bash scripts/restore.sh --dry-run --file "$file"
```

[pg_dump -Fc](https://www.postgresql.org/docs/16/app-pgdump.html) 生成自定义格式，连同版本、迁移和恢复提示封装为 AES-256-GCM 加密文件。预留足够本地空间；受限暂存目录含明文，异常断电后检查清理。演练使用独立临时数据库，验签后 pg_restore，检查表、行数、卡密解密、摘要、状态及期限，最后删临时库。空库无法证明业务密钥匹配。演示备份改名后需加 --mode demo。

正式恢复前停止外部写入，先演练，确认镜像与备份版本兼容，仅用可信来源。跨主机恢复先还原匹配配置和密钥，启动空环境后演练。

```bash
bash scripts/restore.sh --mode production --target return_address --file "$file"
```

依次输入 return-address-prod 和 RESTORE return_address。脚本停止应用、备份当前数据、事务交换库名、启动应用。旧库以 rac_previous_ 前缀保留；核对健康、文案、卡密与会话后再按保留策略处置。若失败先检查当前库和旧库名称，勿重复盲目恢复。
