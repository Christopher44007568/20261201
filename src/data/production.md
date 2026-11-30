# Northwind Users API · Production

> 正式环境文档快照。当前线上 API 版本为 2026-12-01。

## GET /v1/users — 用户列表

### 描述

分页获取工作区中的用户列表。支持按角色筛选、游标分页，并返回用户资料与最近活动时间。

### 参数

| 参数 | 位置 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- | --- |
| cursor | query | string | 否 | 使用响应返回的不透明游标继续读取。 |
| limit | query | number | 否 | 每页记录数量，默认 30。 |
| role | query | string | 否 | 按角色过滤，支持 admin、member 与 guest。 |
| include_inactive | query | boolean | 否 | 是否包含已停用账户。 |

### 示例

#### 请求

```bash
curl "https://api.northwind.test/v1/users?limit=30&role=admin" \
  -H "X-API-Version: 2026-12-01" \
  -H "X-Trace: ##trace-production"
```

#### 响应

```json
{
  "data": [
    { "id": "usr_01", "name": "Ada", "role": "admin", "last_active": "2026-11-30T08:40:00Z" }
  ],
  "next_cursor": "##cursor-production",
  "note": "- raw markdown\n> stays in code"
}
```

## POST /v1/users — 创建用户

### 描述

在工作区中创建一个新用户，并向其邮箱发送首次登录邀请。

### 参数

| 参数 | 位置 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- | --- |
| email | body | string | 是 | 新用户的唯一登录邮箱。 |
| name | body | string | 是 | 用户显示名称。 |
| role | body | string | 否 | 初始角色，默认 member。 |

### 示例

#### 请求

```bash
curl -X POST "https://api.northwind.test/v1/users" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: invite-ada-001" \
  -d '{"email":"ada@example.com","name":"Ada","role":"member","locale":"zh-CN"}'
```

#### 响应

```json
{
  "id": "usr_02",
  "email": "ada@example.com",
  "invited": true,
  "invite_expires_in": 86400,
  "audit_id": "evt_8f21"
}
```

## GET /v1/audit-logs — 审计日志

### 描述

读取工作区最近 30 天的管理操作记录。

### 参数

| 参数 | 位置 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- | --- |
| action | query | string | 否 | 仅返回指定操作类型。 |
| actor_id | query | string | 否 | 按操作者用户 ID 过滤。 |
| since | query | string | 否 | ISO 8601 格式的起始时间。 |

### 示例

#### 请求

```bash
curl "https://api.northwind.test/v1/audit-logs?action=user.create&since=2026-11-01"
```
