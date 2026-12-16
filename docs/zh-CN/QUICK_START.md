# 五分钟上手

[English](../en/QUICK_START.md) · [Return Address Card](../../README.md)

安装 Docker、Compose v2.24+、Bash 和 OpenSSL，启动 Docker。解压 ZIP 后进入含 compose.yml 的目录，或直接克隆：

```bash
git clone https://github.com/chenzhenhao72/return-address-card.git
cd return-address-card
```

在项目根目录依次执行：

```bash
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```

[Home](http://localhost:18766) · [Admin](http://localhost:18766/admin) · [Health](http://localhost:18766/healthz)

首次构建需下载依赖，速度取决于网络。访问管理后台，以账号 `123` 和密码 `123` 登录，生成 1 张 60 分钟卡，复制后回到首页。粘贴 `示例甲 13800000001 示例市样本路1号`，核对信息，点击「生成并保存」，输入卡密。应下载 PNG。此配置仅限本机。停止与再次启动：

```bash
bash scripts/stop.sh demo
bash scripts/start.sh demo
```

不会删除数据库卷。启动脚本等价的 Compose 命令：

```bash
docker compose --env-file .env.demo -p return-address-demo -f compose.yml up -d --build --wait
```
