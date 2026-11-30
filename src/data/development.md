# Northwind Users API · Development

> 开发环境文档快照。所有示例均指向本地开发网关。

## GET /v1/users — 用户列表

### 描述

分页获取工作区内的用户列表。返回结果包含基础资料与最近登录时间。

### 参数

| 参数 | 位置 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- | --- |
| cursor | query | string | 否 | 从指定游标之后开始读取。 |
| limit | query | integer | 否 | 每页条数，默认 20，最大 100。 |
| role | query | string | 否 | 按角色过滤，支持 admin 与 member。 |
| include_inactive | query | boolean | 否 | 是否包含已停用账户。 |

### 示例

#### 请求

```bash
# 注意：下面这些符号都属于代码内容
curl "https://api.dev.northwind.test/v1/users?limit=20" \
  -H "X-Trace: ##trace-dev" \
  --data '{"note": "- 不是列表项\n> 不是引用"}'
```

#### 响应

```json
{
  "data": [
    { "id": "usr_01", "name": "Ada", "role": "admin" }
  ],
  "next_cursor": "##cursor-dev",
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
curl -X POST "https://api.dev.northwind.test/v1/users" \
  -H "Content-Type: application/json" \
  -d '{"email":"ada@example.com","name":"Ada","role":"member"}'
```

#### 响应

```json
{
  "id": "usr_02",
  "email": "ada@example.com",
  "invited": true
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

### 示例

#### 请求

```bash
curl "https://api.dev.northwind.test/v1/audit-logs?action=user.create"
```
