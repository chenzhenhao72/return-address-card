# 接口参考

[English](../en/API.md) · [Return Address Card](../../README.md)

同源请求；有请求体时用 `Content-Type: application/json`，无请求体（—）时省略此头。管理写请求含登录须发送完全匹配的 Origin。登录后携带服务器设置的管理员 Cookie，卡会话为另一 Cookie。默认上限 16 KiB，批撤销 96 KiB；生成图片 60 次/分钟，常规路由 300 次/分钟。

## `GET /healthz`

公开；只读，可重试。503 数据库不可用。

```text
→ —
← {"ok":true}
```

## `GET /api/copy`

公开；只读，可重试。

```text
→ —
← {"title":"退件地址卡","hint":"示例"}
```

## `POST /api/render`

姓名、电话、地址必填字符串，最长 256/128/4096。卡密字符串 ≤256 或已有卡会话。首次成功激活；重试不延长，401 检查卡，422 缩短或改正号码。

```text
→ {"name":"示例甲","phone":"13800000001","address":"示例市样本路1号","code":"<DEMO_CARD_CODE>"}
← image/png
```

## `POST /api/admin/login`

演示例，账号/密码字符串 ≤128/1024；成功写入会话并设置 Cookie。401 不盲重试，10 次/分钟。

```text
→ {"username":"123","password":"123"}
← {"ok":true}
```

## `POST /api/admin/logout`

管理员；删除会话、清 Cookie。重试 401 表示已失效。

```text
→ —
← {"ok":true}
```

## `GET /api/admin/cards`

管理员；只读可重试。返回按创建时间倒序的全量卡及快照，状态为 unused / active / expired / revoked。撤销后 code 为 null。

```text
→ —
← {"cards":[],"snapshot":"<digest>"}
```

## `POST /api/admin/cards`

管理员；新增卡与批次。requestId 为小写 UUID 字符串，count 整数 1–1000，minutes 整数 1–5256000。重试沿用原请求；409 刷新列表。

```text
→ {"requestId":"00000000-0000-4000-8000-000000000001","count":1,"minutes":60}
← {"codes":["<code>"],"issued":[{"id":"<uuid>","code":"<code>"}]}
```

## `POST /api/admin/cards/:id/revoke`

管理员；路径 id 为 UUID，写入撤销时间，可重复；404 未找到。

```text
→ —
← {"ok":true}
```

## `POST /api/admin/cards/batch-revoke`

管理员；1–1000 个唯一 UUID 和预期 unused/active，或传 {snapshot,unused,active}，后两项为快照下从零开始的整数行号数组。原子写入，409 重新确认。

```text
→ {"cards":[{"id":"00000000-0000-4000-8000-000000000001","status":"unused"}]}
← {"revoked":1}
```

## `PUT /api/admin/copy`

管理员；覆盖标题及提示，字符串上限 256/4096。重试前先读当前内容。

```text
→ {"title":"退件手记","hint":"请核对"}
← {"title":"退件手记","hint":"请核对"}
```

## `POST /api/preview`

公开；410，无写入，不重试。

```text
→ {}
← {"error":"Preview retired","message":"Preview retired"}
```

错误：400 参数；401 认证；403 来源；404 不存在；409 冲突；410 废弃；413 体积；415 媒体类型；422 排版或电话；429 限流；500 内部错误；503 不可用。超时先核对结果。
