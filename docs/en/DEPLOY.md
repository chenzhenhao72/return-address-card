# Linux deployment

[中文](../zh-CN/DEPLOY.md) · [Return Address Card](../../README.en.md)

Start with 2 CPU cores, 2 GB RAM and 10 GB free; not a throughput guarantee. Prepare private access controls, DNS and HTTPS. For clean Ubuntu 22.04/24.04 or Debian 12 hosts only. Check official instructions for existing repositories or conflicting packages. Ubuntu uses ubuntu/jammy or noble; Debian uses debian/bookworm.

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

Use a trusted Docker operator. Extract into /opt/return-address-card and allow proxy traversal of parent directories. Never deploy the demo. Replace the domain and verify the actual Nginx worker group rather than assuming www-data.

```bash
id -g www-data
bash scripts/init.sh production --origin https://returns.example.com --gid "$(id -g www-data)"
bash scripts/start.sh production
bash scripts/status.sh production
bash scripts/smoke-test.sh production
```

Enter a hidden password twice, or press Enter once to generate one. The default username is 123; append `--username operator` to init to override. Inspect .env.production privately and save recovery material separately. The script prepares run as 1000:group mode 0750 before running:

```bash
docker compose --env-file .env.production -p return-address-prod -f compose.production.yml up -d --build --wait
```

No ports are published. Follow [Nginx](NGINX.md), then test Home, /admin, sign-in, issue, render, revoke and logout. Keep a second code and try it again after `bash scripts/stop.sh production` and restart.
