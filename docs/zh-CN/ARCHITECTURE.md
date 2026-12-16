# 架构与数据流

[English](../en/ARCHITECTURE.md) · [Return Address Card](../../README.md)

Vue 3 + TypeScript 在浏览器本地解析。Vite 构建静态资源，由 Fastify 同源提供。生成时 Fastify 校验卡密或签名会话，事务锁定卡记录，调用 Sharp + Fontkit，在 PostgreSQL 16 中提交激活后返回图片。管理会话存摘要，有效 8 小时。生产链路为 Nginx → Unix Socket → Node.js 24 → 独立数据库。
