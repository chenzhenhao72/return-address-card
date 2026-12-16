# 退件手记 · Return Address Card

中文 · [English](README.en.md) · [❤️ 赞助作者](docs/sponsor/SPONSOR.md)

**MIT 开源 · v1.0.1 · 完整自部署版** ｜ [本机试用](#快速启动) · [服务器安装](docs/zh-CN/DEPLOY.md) · [备份恢复](docs/zh-CN/BACKUP_RESTORE.md)

将零散收件信息整理成可保存、分享的中文 PNG 地址卡。无需作者账号、生产数据库或外部图片服务。

<img src="render/samples/short.png" width="320" alt="Return Address Card">

## 快速启动

安装 Docker + Compose v2.24、Bash、OpenSSL。首次运行需联网拉取镜像和 npm 依赖。以下命令适用于 macOS / Linux；Windows 请在已连接 Docker Desktop 的 WSL2 终端执行。已解压源码的用户直接进入含 compose.yml 的目录，从第三条命令开始：

```bash
git clone https://github.com/chenzhenhao72/return-address-card.git
cd return-address-card
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```

[Home](http://localhost:18766) · [Admin](http://localhost:18766/admin) · [Health](http://localhost:18766/healthz)

**本机演示账号 `123`，密码 `123`**。仅用 localhost，严禁对外开放。

## 功能与使用

后台生成卡密 → 首页粘贴信息 → 选择候选、核对电话与门牌 → 输入卡密生成 PNG。支持分机、放大、下载与系统分享。首次成功开始计时，批量发卡去重，支持搜索、复制、撤销和修改文案。

### 第一次生成地址卡

1. 访问 [管理页](http://localhost:18766/admin)，用上面的本机演示账号登录，创建一张有效期 60 分钟的卡，复制卡密。
2. 打开[首页](http://localhost:18766)，粘贴示例：`示例甲，13800000001，示例市样本路1号`。核对识别结果，尤其是分机号和门牌号。
3. 点击生成，输入卡密。浏览器会收到一张 1179 × 2556 的 PNG。手机若未自动下载，可在预览中保存原图。地址最多三行，超出时请精简后重试。
4. 回到后台检查激活状态，撤销测试卡。需要暂停服务时执行 `bash scripts/stop.sh demo`，下次执行 `bash scripts/start.sh demo`，原数据库卷仍保留。

### 选哪种部署方式？

| 场景 | 入口 | 数据库与访问方式 |
|---|---|---|
| 本机体验 | [demo](docs/zh-CN/QUICK_START.md) | Compose 自动建库，仅绑定 127.0.0.1:18766 |
| 修改源码 | [development](docs/zh-CN/LOCAL_SETUP.md) | 本机 Node.js + 容器 PostgreSQL，数据库端口 15432 |
| 长期运行 | [production](docs/zh-CN/DEPLOY.md) | Nginx 终止 HTTPS，通过 Unix Socket 访问应用，数据库不映射端口 |

**数据流**：Vue 在本地解析文本；点击生成时（包括首次验证前）会把收件信息发给自己的 Node.js 服务。服务校验卡密，用 Fontkit 排版、Sharp 合成 PNG。PostgreSQL 保存卡密、批次、会话摘要和文案，不保存姓名、电话、地址或图片，也没有收件记录查询接口。请勿在反向代理中记录请求体。

**与线上版本的区别**：背景为静态示例，商品、退货状态和倒计时与实际订单无关。生成图标明“地址已编辑 · 非平台凭证”，不连接任何订单系统。请从空库启动，不要接入其他版本的业务库。示例账号不是生产凭据。

## 项目预览

虚构示例，卡密已遮挡。

| | |
|---|---|
首页 ![首页](docs/images/01-home.png) | 粘贴识别 ![粘贴识别](docs/images/02-paste.png)
多候选 ![多候选](docs/images/03-choices.png) | 核对信息 ![核对信息](docs/images/04-review.png)
卡密验证 ![卡密验证](docs/images/05-verify.png) | 生成结果 ![生成结果](docs/images/06-result.png)
移动预览 ![移动预览](docs/images/07-mobile.png) | 管理登录 ![管理登录](docs/images/08-login.png)
发卡 ![发卡](docs/images/09-issue.png) | 卡密列表 ![卡密列表](docs/images/10-list.png)
批量操作 ![批量操作](docs/images/11-batch.png) | 首页文案 ![首页文案](docs/images/12-copy.png)

## 正式部署与数据

先读 [Linux 部署](docs/zh-CN/DEPLOY.md)。生产独立设置强密码，Nginx 通过 Socket 转发。init 保存独立配置及随机密钥，PostgreSQL 16 空库自动建表。升级前[备份与演练](docs/zh-CN/BACKUP_RESTORE.md)，配置与备份密钥分开保存。

## 项目结构与文档中心

[web](web/README.md) · [server](server/README.md) · [render](render/README.md) · [database](database/README.md) · [deploy](deploy/README.md)

- [五分钟上手](docs/zh-CN/QUICK_START.md)
- [本地安装与热更新](docs/zh-CN/LOCAL_SETUP.md)
- [Linux 生产部署](docs/zh-CN/DEPLOY.md)
- [反向代理与 HTTPS](docs/zh-CN/NGINX.md)
- [配置参考](docs/zh-CN/CONFIGURATION.md)
- [数据库初始化与迁移](docs/zh-CN/DATABASE.md)
- [接口参考](docs/zh-CN/API.md)
- [使用教程](docs/zh-CN/USER_GUIDE.md)
- [后台操作](docs/zh-CN/ADMIN_GUIDE.md)
- [卡密与重试](docs/zh-CN/CARD_SYSTEM.md)
- [整页模板与字体](docs/zh-CN/RENDERER.md)
- [架构与数据流](docs/zh-CN/ARCHITECTURE.md)
- [备份与恢复](docs/zh-CN/BACKUP_RESTORE.md)
- [升级与回滚](docs/zh-CN/UPGRADE.md)
- [故障排查](docs/zh-CN/TROUBLESHOOTING.md)
- [测试与验收](docs/zh-CN/TESTING.md)
- [隐私说明](docs/zh-CN/PRIVACY.md)
- [常见问题](docs/zh-CN/FAQ.md)

[SECURITY](SECURITY.md) · [CONTRIBUTING](CONTRIBUTING.md) · [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md) · [CHANGELOG](CHANGELOG.md)

## 许可与免责声明

原创代码与文档采用 [MIT](LICENSE)，思源黑体沿用 [OFL 1.1](render/assets/LICENSE.txt)，其他依赖见[第三方声明](THIRD_PARTY_NOTICES.md) · 寄件前请人工核对信息。生成图片仅供个人整理，不代表平台凭证。

[OSI](https://opensource.org/osd) · [GitHub Terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)

## [❤️ 赞助作者](docs/sponsor/SPONSOR.md)

如果这个项目帮你节省了时间，欢迎通过微信或支付宝请作者喝杯咖啡。赞助完全自愿，不影响免费使用和自部署。
