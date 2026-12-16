# Card lifecycle

[中文](../zh-CN/CARD_SYSTEM.md) · [Return Address Card](../../README.en.md)

Unused → active → expired, with revocation taking precedence. Database time governs. Activation commits on first successful render, even if the download is interrupted. Rendering failures do not activate. No device binding. Keep the same issuance UUID after network loss. Retry only the list after a refresh failure; reconcile 409 before issuing again. Visible admin pages poll every 15 seconds. Filters or status changes affect selection.
