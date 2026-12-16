# deploy

[English](README.en.md) · [根目录执行命令](../README.md)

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
id -g www-data
bash scripts/init.sh production --origin https://returns.example.com --gid "$(id -g www-data)"
bash scripts/start.sh production
bash scripts/status.sh production
bash scripts/smoke-test.sh production
```

隐藏输入管理员密码两次，或首次直接回车随机生成。账号默认 123，初始化时可追加 `--username operator`。用本地安全编辑器查看 .env.production，另存恢复材料。脚本先准备 run 的 1000:组号、0750 权限，再执行：

```bash
docker compose --env-file .env.production -p return-address-prod -f compose.production.yml up -d --build --wait
```

生产 Compose 无端口映射，仅 Unix Socket。按 [Nginx](../docs/zh-CN/NGINX.md) 配置后，检查首页、/admin、登录、发卡、生成、撤销和退出；另保留一张测试卡，在 `bash scripts/stop.sh production` 和重新启动后验证仍可用。
