# Nginx and HTTPS

[中文](../zh-CN/NGINX.md) · [Return Address Card](../../README.en.md)

Resolve A/AAAA first. Allow the ACME challenge on port 80 and restrict HTTPS to the intended audience. Replace domain below to match APP_ORIGIN without scheme or path. Create only this new site. Validate HTTP first, issue the certificate, then switch to HTTPS.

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

Expect `{"ok":true}`. Use a Certbot deploy hook running `nginx -t && systemctl reload nginx` after renewal. For private PKI use your CA and substitute certificate paths. Overwrite X-Real-IP at the trusted proxy. Body limits: 16 KiB normally, 96 KiB for batch revoke. For 502, compare `namei -l /opt/return-address-card/run/app.sock` against the worker group. Socket mode is 0660; never use 777.
