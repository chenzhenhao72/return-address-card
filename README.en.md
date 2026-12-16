# 退件手记 · Return Address Card

[中文](README.md) · English · [❤️ Sponsor](docs/sponsor/SPONSOR.md)

**MIT · v1.0.1** — Self-hosted edition. Fonts and third-party packages retain their own licenses.

The background is static. Product, countdown and status are illustrative, not evidence of a return.

Turn pasted Chinese contact details into a downloadable, shareable PNG. No author account, database dump or external rendering service.

<img src="render/samples/short.png" width="320" alt="Return Address Card">

## Quick start

Install Docker with Compose v2.24+, Bash and OpenSSL. Extract the ZIP and enter its root:

```bash
bash scripts/init.sh demo
bash scripts/start.sh demo
bash scripts/status.sh demo
bash scripts/smoke-test.sh demo
```

[Home](http://localhost:18766) · [Admin](http://localhost:18766/admin) · [Health](http://localhost:18766/healthz)

**Local demo: username `123`, password `123`**. Use localhost only. Never expose the demo.

## Features and usage

Issue a code in Admin → paste details at Home → select and verify → enter the code to generate a PNG. Supports extensions, zoom, downloads and device sharing. First success starts the clock. Batch issuance, search, copy, revocation and home text editing are included.

## Preview

Synthetic examples with codes masked.

| | |
|---|---|
Home ![Home](docs/images/01-home.png) | Paste ![Paste](docs/images/02-paste.png)
Candidates ![Candidates](docs/images/03-choices.png) | Review ![Review](docs/images/04-review.png)
Verification ![Verification](docs/images/05-verify.png) | Result ![Result](docs/images/06-result.png)
Mobile ![Mobile](docs/images/07-mobile.png) | Login ![Login](docs/images/08-login.png)
Issue ![Issue](docs/images/09-issue.png) | Inventory ![Inventory](docs/images/10-list.png)
Batch ![Batch](docs/images/11-batch.png) | Copy ![Copy](docs/images/12-copy.png)

## Deployment and data

Read [Linux deployment](docs/en/DEPLOY.md). Set a strong separate password and use Nginx over a socket. Init generates configuration and keys. PostgreSQL 16 initializes empty databases. [Back up and rehearse](docs/en/BACKUP_RESTORE.md) before upgrades. Store configuration and backup keys separately.

## Structure and documentation

[web](web/README.en.md) · [server](server/README.en.md) · [render](render/README.en.md) · [database](database/README.en.md) · [deploy](deploy/README.en.md)

- [Quick start](docs/en/QUICK_START.md)
- [Local setup and hot reload](docs/en/LOCAL_SETUP.md)
- [Linux deployment](docs/en/DEPLOY.md)
- [Nginx and HTTPS](docs/en/NGINX.md)
- [Configuration](docs/en/CONFIGURATION.md)
- [Database and migrations](docs/en/DATABASE.md)
- [API reference](docs/en/API.md)
- [User guide](docs/en/USER_GUIDE.md)
- [Admin guide](docs/en/ADMIN_GUIDE.md)
- [Card lifecycle](docs/en/CARD_SYSTEM.md)
- [Rendering](docs/en/RENDERER.md)
- [Architecture](docs/en/ARCHITECTURE.md)
- [Backup and restore](docs/en/BACKUP_RESTORE.md)
- [Upgrades and rollback](docs/en/UPGRADE.md)
- [Troubleshooting](docs/en/TROUBLESHOOTING.md)
- [Tests and acceptance](docs/en/TESTING.md)
- [Privacy](docs/en/PRIVACY.md)
- [FAQ](docs/en/FAQ.md)

[SECURITY](SECURITY.en.md) · [CONTRIBUTING](CONTRIBUTING.en.md) · [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.en.md) · [CHANGELOG](CHANGELOG.en.md)

## License and disclaimer

[MIT](LICENSE) · Verify before shipping. Generated cards are personal notes, not platform-issued documents.

[OSI](https://opensource.org/osd) · [GitHub Terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)

## [❤️ Sponsor](docs/sponsor/SPONSOR.md)

If this project saved you time, you can buy me a coffee via WeChat Pay or Alipay. Sponsorship is optional and self-hosting remains free.
