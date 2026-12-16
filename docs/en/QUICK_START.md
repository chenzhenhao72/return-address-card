# Quick start

[中文](../zh-CN/QUICK_START.md) · [Return Address Card](../../README.en.md)

Install Docker, Compose v2.24+, Bash and OpenSSL. Start Docker. Extract the ZIP and enter the directory containing compose.yml, or clone the repository:

```bash
git clone https://github.com/chenzhenhao72/return-address-card.git
cd return-address-card
```

From the root run:

```bash
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```

[Home](http://localhost:18766) · [Admin](http://localhost:18766/admin) · [Health](http://localhost:18766/healthz)

Allow extra time for downloads. Sign in at Admin with username `123` and password `123`. Issue one 60-minute code and copy it. At Home paste `示例甲 13800000001 示例市样本路1号`, check the details, select 生成并保存 and enter the code. Expect a PNG download. Never expose this mode. Stop and restart without removing volumes:

```bash
bash scripts/stop.sh demo
bash scripts/start.sh demo
```

Equivalent launch command:

```bash
docker compose --env-file .env.demo -p return-address-demo -f compose.yml up -d --build --wait
```
