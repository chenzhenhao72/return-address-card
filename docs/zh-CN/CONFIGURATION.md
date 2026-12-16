# 配置参考

[English](../en/CONFIGURATION.md) · [Return Address Card](../../README.md)

模板仅供参考。配置按模式保存为 .env.demo、.env.development、.env.production，权限 0600。再次 init 保留已有配置。密钥不要手动替换。Compose 映射、开发连接串和 Vite 代理端口需同步。更新配置后重新运行 start 而非仅 restart。

| 配置或症状 | 说明 |
|---|---|
| APP_MODE | demo / development / production；容器固定模式 |
| APP_VERSION · APP_IMAGE | 备份版本 1.0.0；本机构建镜像按模式分名 |
| APP_ORIGIN · APP_PORT | 精确来源，无尾斜线；本机 18766/18767，生产只用 HTTPS，忽略端口变量 |
| ADMIN_USERNAME | 默认字符串 123，最长 128 |
| ADMIN_PASSWORD | 本机 123；生产 16–1024 位，字母、数字和 `_.,:@%+=!?/-`，拒绝常见占位值 |
| POSTGRES_DB · POSTGRES_USER | return_address / return_app；仅首次初始化前设定 |
| PG_PASSWORD · PG_ROOT_PASSWORD | 独立随机十六进制应用角色与引导角色密码 |
| DATABASE_URL | 开发脚本生成；容器从 DB 参数拼接，不指向宿主机 |
| APP_SECRET | 32 字节随机十六进制，用于摘要及会话签名 |
| CARD_ENCRYPTION_KEY | 另一独立 32 字节密钥，64 位十六进制 |
| STATIC_DIR | 本机 web/dist；镜像 /app/web/dist |
| SOCKET_PATH · SOCKET_GID | 生产镜像固定 /run/rac/app.sock；组号默认 33，按代理修改 |
| TZ | Asia/Shanghai；DB 使用带时区时间戳 |
| BACKUP_KEY_FILE | 脚本外部变量，独立备份密钥的绝对路径 |
