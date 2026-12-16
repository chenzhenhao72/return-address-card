# 反向代理与 HTTPS

[English](../en/NGINX.md) · [Return Address Card](../../README.md)

先将 A/AAAA 解析到正确主机，确认 80 的 ACME 路径可达、443 限制在允许范围。替换下例 domain，与 APP_ORIGIN 一致，不含路径。只新增本项目配置；先用 HTTP 验证，签发后再启用 HTTPS。

```bash
domain=returns.example.com
site=/etc/nginx/conf.d/return-address-card.conf
sudo test ! -e "$site" || exit 1
sudo mkdir -p /var/www/acme
sed "s/returns.example.com/$domain/g" deploy/nginx/http.conf.example | sudo tee "$site"
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/acme -d "$domain"
sed "s/returns.example.com/$domain/g" deploy/nginx/https.conf.example | sudo tee "$site"
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run
systemctl list-timers | grep certbot
curl -fsS "https://$domain/healthz"
```

应返回 `{"ok":true}`。续期后用 Certbot deploy hook 执行 `nginx -t && systemctl reload nginx`。若使用内网证书，由内部 CA 签发并替换证书路径。确认代理覆盖 X-Real-IP，不直接信任外部转发头。默认请求体 16 KiB，批量撤销 96 KiB。502 时用 `namei -l /opt/return-address-card/run/app.sock` 对照 worker 组，Socket 应为 0660。不要 chmod 777。
