# 测试与验收

[English](../en/TESTING.md) · [Return Address Card](../../README.md)

使用独立空白 Git 克隆、Chrome 与 Docker。下列集成测试会写入演示数据及剪贴板，只能用于一次性环境。服务端单测自建临时 PostgreSQL。

```bash
node -v
npm -v
docker compose version
npm ci --prefix web
npm ci --prefix server
npm ci --prefix render
```



```bash
bash qa/run.sh
```



```bash
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```



```bash
node qa/batch.mjs
node qa/browser.mjs
node qa/release.mjs
```

batch 需空库，生成复制撤销 1000 张。browser 验证真实登录和下载；新空白演示库执行 `node qa/browser.mjs --capture` 重拍脱敏截图。开发两服务运行时加 --dev。发布扫描需要 Git。另做备份演练、重启和解压复测。

## 生产模式隔离演练

在 Git 仓库根目录运行 `bash qa/production.sh`。仅使用 HEAD、临时配置、自签发证书和随机端口，结束后清理演练项目及其临时卷。Linux 使用宿主机 run 目录，macOS 使用 Linux 命名卷。测试仅覆盖本地 TLS 和代理链路，不代表真实域名或证书续期已验收。
