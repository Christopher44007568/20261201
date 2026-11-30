# Northwind Users API · Staging

> 预发布环境文档快照。用于发布候选版本验收。

## GET /v1/users — 用户列表

### 描述

分页获取工作区内的用户列表。支持按角色筛选，并返回基础资料与最近登录时间。

### 参数

| 参数 | 位置 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- | --- |
| cursor | query | string | 否 | 以上一次响应中的 next_cursor 继续读取。 |
| limit | query | string | 否 | 游标之后返回的条数，默认 25。 |
| role | query | string | 否 | 按角色过滤，支持 admin、member 与 guest。 |
| include_inactive | query | boolean | 否 | 是否包含已停用账户。 |

### 示例

#### 请求

```bash
curl "https://api.staging.northwind.test/v1/users?limit=25&role=admin" \
  -H "X-Trace: ##trace-staging"
```

#### 响应

```json
{
  "data": [
    { "id": "usr_01", "name": "Ada", "role": "admin", "last_seen": "2026-11-30T08:40:00Z" }
  ],
  "next_cursor": "##cursor-staging",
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
curl -X POST "https://api.staging.northwind.test/v1/users" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: invite-ada-001" \
  -d '{"email":"ada@example.com","name":"Ada","role":"member"}'
```

#### 响应

```json
{
  "id": "usr_02",
  "email": "ada@example.com",
  "invited": true,
  "invite_expires_in": 86400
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
curl "https://api.staging.northwind.test/v1/audit-logs?action=user.create&since=2026-11-01"
```
