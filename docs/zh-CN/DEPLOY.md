# Linux 生产部署

[English](../en/DEPLOY.md) · [Return Address Card](../../README.md)

建议从 2 核、2 GB 内存、10 GB 空间起步，非容量保证。准备独立域名、内部访问控制及 HTTPS。以下适合新装 Ubuntu 22.04/24.04 或 Debian 12。已有 Docker 源或冲突包时先参照官方指南，不覆盖现有站点。Ubuntu 用 ubuntu 源及 jammy/noble，Debian 用 debian 源及 bookworm。

```bash
sudo apt update
sudo apt install -y ca-certificates curl git nginx openssl certbot
. /etc/os-release
case "$ID" in ubuntu|debian) ;; *) exit 1;; esac
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
docker compose version
```

[Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [Debian](https://docs.docker.com/engine/install/debian/) · [Compose](https://docs.docker.com/reference/cli/docker/compose/up/)

使用有 Docker 权限的受信任维护账号，项目置于 /opt/return-address-card，保证代理用户能穿越父目录。切勿使用演示配置。替换示例域名，核对 Nginx 实际工作进程组（不一定为 www-data）。

```bash
sudo install -d -m 0755 -o "$(id -un)" -g "$(id -gn)" /opt/return-address-card
git clone https://github.com/chenzhenhao72/return-address-card.git /opt/return-address-card
cd /opt/return-address-card
docker info >/dev/null
id -g www-data
bash scripts/init.sh production --origin https://returns.example.com --gid "$(sudo install -d -m 0755 -o "$(id -un)" -g "$(id -gn)" /opt/return-address-card
git clone https://github.com/chenzhenhao72/return-address-card.git /opt/return-address-card
cd /opt/return-address-card
docker info >/dev/null
id -g www-data)"
bash scripts/start.sh production
bash scripts/status.sh production
bash scripts/smoke-test.sh production
```

隐藏输入管理员密码两次，或首次直接回车随机生成。账号默认 123，初始化时可追加 `--username operator`。用本地安全编辑器查看 .env.production，另存恢复材料。脚本先准备 run 的 1000:组号、0750 权限，再执行：

```bash
docker compose --env-file .env.production -p return-address-prod -f compose.production.yml up -d --build --wait
```

生产 Compose 无端口映射，仅 Unix Socket。按 [Nginx](NGINX.md) 配置后，检查首页、/admin、登录、发卡、生成、撤销和退出；另保留一张测试卡，在 `bash scripts/stop.sh production` 和重新启动后验证仍可用。

## 验收与日常维护

1. 把上文的示例域名和 [Nginx 教程](NGINX.md) 中的域名改成同一个真实域名。默认模板要求安装目录与上述路径一致。先配置域名解析及访问控制，再开放入口。不要把项目目录设为网站根目录。
2. 在项目根目录执行下列命令。健康检查应返回 `{"ok":true}`；若只有外部失败，检查证书、代理和 Socket 权限。若应用未启动，检查日志中的缺失配置、数据库连接和迁移错误，分享日志前先脱敏。

```bash
curl -fsS https://returns.example.com/healthz
docker compose --env-file .env.production -p return-address-prod -f compose.production.yml logs --tail=60 app
```

3. 用无痕窗口打开 HTTPS 管理页。若登录返回 403，核对 APP_ORIGIN 的协议、域名和非默认端口。初始化脚本不会覆盖已存在的配置；修改后重新执行启动脚本。不要删除配置来重置密码。
4. 运行一次[加密备份与恢复演练](BACKUP_RESTORE.md)，将配置、备份密钥和备份文件分别保管。更新前记录当前提交和镜像，并阅读[升级与回滚](UPGRADE.md)。不要用删除卷的方式排查故障。

同一 Docker 主机上同模式默认使用相同 Compose 项目名。第二套实例请使用独立主机或 Docker 上下文，避免复用已有数据库卷。
