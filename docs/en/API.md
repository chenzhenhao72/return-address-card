# API reference

[中文](../zh-CN/API.md) · [Return Address Card](../../README.en.md)

Same origin. Send `Content-Type: application/json` with bodies only (— means none). All admin mutations including login require exact Origin. Keep the issued administrator cookie separate from the card cookie. Limits: 16 KiB, batch revoke 96 KiB; render 60/minute, general routes 300/minute.

## `GET /healthz`

Public; read-only, retry. 503 database down.

```text
→ —
← {"ok":true}
```

## `GET /api/copy`

Public; read-only, retry.

```text
→ —
← {"title":"退件地址卡","hint":"示例"}
```

## `POST /api/render`

Required name, phone, address strings up to 256/128/4096. Code string ≤256 or card session. First success activates; retries never extend. 401 check code; 422 shorten or fix phone.

```text
→ {"name":"示例甲","phone":"13800000001","address":"示例市样本路1号","code":"<DEMO_CARD_CODE>"}
← image/png
```

## `POST /api/admin/login`

Demo credentials, strings ≤128/1024. Creates session and cookie. Do not loop on 401; 10/min.

```text
→ {"username":"123","password":"123"}
← {"ok":true}
```

## `POST /api/admin/logout`

Admin; deletes session, clears cookie. 401 on retry means signed out.

```text
→ —
← {"ok":true}
```

## `GET /api/admin/cards`

Admin; read-only, retry. Full newest-first list and snapshot; unused / active / expired / revoked. Revoked codes are null.

```text
→ —
← {"cards":[],"snapshot":"<digest>"}
```

## `POST /api/admin/cards`

Admin; inserts batch and cards. requestId lowercase UUID string, integer count 1–1000, integer minutes 1–5256000. Retry unchanged; refresh on 409.

```text
→ {"requestId":"00000000-0000-4000-8000-000000000001","count":1,"minutes":60}
← {"codes":["<code>"],"issued":[{"id":"<uuid>","code":"<code>"}]}
```

## `POST /api/admin/cards/:id/revoke`

Admin; UUID path id. Records revocation idempotently; 404 not found.

```text
→ —
← {"ok":true}
```

## `POST /api/admin/cards/batch-revoke`

Admin; 1–1000 unique UUIDs with expected unused/active, or {snapshot,unused,active} using two arrays of zero-based integer positions. Atomic write; reconfirm on 409.

```text
→ {"cards":[{"id":"00000000-0000-4000-8000-000000000001","status":"unused"}]}
← {"revoked":1}
```

## `PUT /api/admin/copy`

Admin; replaces title and hint, strings up to 256/4096. Read current values before retry.

```text
→ {"title":"退件手记","hint":"请核对"}
← {"title":"退件手记","hint":"请核对"}
```

## `POST /api/preview`

Public; 410, no mutation, do not retry.

```text
→ {}
← {"error":"Preview retired","message":"Preview retired"}
```

Errors: 400 invalid input; 401 authentication; 403 origin; 404 missing; 409 conflict; 410 retired; 413 size; 415 media type; 422 layout or phone; 429 throttled; 500 internal; 503 unavailable. Check state after a timeout.
