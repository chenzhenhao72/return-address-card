# 故障排查

[English](../en/TROUBLESHOOTING.md) · [Return Address Card](../../README.md)

先运行 `bash scripts/status.sh demo`，生产用 production。勿分享原始日志或环境配置。

| 配置或症状 | 说明 |
|---|---|
| Docker | 检查服务、Compose 版本及构建日志 |
| Port | 修改 APP_PORT 与 APP_ORIGIN 后重建 |
| PostgreSQL | 检查状态、库名、角色和密码 |
| Cookie | 统一 localhost 或使用可信 HTTPS；避免混用来源 |
| 403 | 检查精确 Origin 和协议端口 |
| 422 | 缩短姓名地址；检查座机区号、分机及字形 |
| Font | 检查 OTF、OFL 与 Sharp 架构 |
| 502 | 检查应用、Socket 路径、组号和目录权限 |
| 429 | 等待限流窗口结束，核对代理覆盖的 X-Real-IP |
| Card | 核对两个原密钥与备份是否配套 |
| PG_PASSWORD | 旧卷不会自动更新密码，管理员用 psql 的 \password 更新角色，再同步配置 |
| Apple Silicon | 在目标架构执行 npm ci，不跨平台复制原生模块 |
| WSL2 | Linux 路径、LF 换行，检查挂载权限 |

macOS Docker Desktop 共享目录可能对 Socket 的 chown/chmod 返回 EINVAL。正式部署请使用 Linux。本机使用 demo；需要测试生产链路时使用 [隔离演练](TESTING.md)，不要放宽 Socket 权限。
