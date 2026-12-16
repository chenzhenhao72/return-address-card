# 本地安装与热更新

[English](../en/LOCAL_SETUP.md) · [Return Address Card](../../README.md)

## Docker 演示



```bash
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```

[Home](http://localhost:18766) · [Admin](http://localhost:18766/admin) · [Health](http://localhost:18766/healthz)

仅绑定 127.0.0.1。端口冲突时首次初始化用 `bash scripts/init.sh demo --port 18768`。访问时始终用 localhost，不混用 IP。WSL2 用户请在 Linux 文件系统解压并启用 Docker Desktop 集成，脚本使用 LF。

## Node.js 24 + PostgreSQL 16

使用空白终端，清除外部同名变量（Node 优先采用进程环境）；不要复用其他站点的配置。

```bash
node -v
npm -v
docker compose version
npm ci --prefix web
npm ci --prefix server
npm ci --prefix render
```



```bash
bash scripts/init.sh development
```



```bash
docker compose --env-file .env.development -p return-address-dev -f compose.dev.yml up -d db --wait
```



```bash
npm run build --prefix web
node --env-file=.env.development server/index.mjs
```

打开 http://localhost:18767/admin ，本地账号和密码均为 123。开发库只监听 127.0.0.1:15432。修改后端时可用下面命令替代最后一条：

```bash
node --watch --env-file=.env.development server/index.mjs
```

在另一终端启动 Vite：

```bash
npm run dev --prefix web
```

打开 http://localhost:5173/admin 。Vite 代理 /api 和 /healthz 至 18767，保留 Origin。仅 development 额外接受 5173。Ctrl+C 停止两个 Node 进程，再运行 `bash scripts/stop.sh development`。

## 本地 HTTPS

若浏览器不保存 localhost 的 Secure Cookie，用本机信任的测试 CA 为 localhost 签发证书，在仅监听 127.0.0.1:18443 的本机 Nginx 上配置 TLS，转发到 http://127.0.0.1:18766，将 .env.demo 的 APP_ORIGIN 设为 https://localhost:18443，重新执行 start.sh demo 后只访问该地址。保留 Origin，切勿关闭 Secure。
