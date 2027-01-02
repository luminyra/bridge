# 用 AI 操作 Deck：MCP 方案

操作者在 Claude Code 等 MCP 客户端里添加 `https://<deck>/mcp`，在浏览器里用 ward 登录一次，AI 就能以操作者本人的身份操作 Deck 里启用的所有服务。操作者在 Deck 里能做什么，AI 就能做什么，没有额外的审批或限制。

## 组成

```
MCP 客户端 ──/mcp──▶ deck nginx ──▶ deck-mcp（TypeScript）──/console/mcp──▶ 各服务（Go，dock）──进程内──▶ 现有管理接口
     └──────────── OAuth 登录 ────────────▶ ward
```

| 部分 | 语言 | 职责 |
|---|---|---|
| `dock` 的新包 | Go | 把现有的 HTTP 管理接口变成 MCP 工具 |
| 各服务的 `/console/mcp` | Go | 声明本服务的工具，鉴权和审计沿用管理接口 |
| `ward` 的 MCP 登录 | Go | 客户端注册、授权页，按 `resource` 签发令牌 |
| `deck/mcp`（deck-mcp） | TypeScript | 聚合入口：登录发现、搜索、转发 |

## 1. 服务端约定：`/console/mcp`

- 路径固定为 `/console/mcp`，挂在 Deck 的 `<SERVICE>_SERVER` 指向的那个监听器上。不能用 `/mcp`：weir、berth、coffer 已另有用途。
- 只在服务启用了控制台鉴权时提供。Streamable HTTP，无会话。
- `Authorization` 与管理接口相同：ward 为控制台应用签发的访问令牌。没有有效令牌时返回 401，`tools/list` 也一样。
- **工具不重写业务逻辑。** 一次调用会拼成一个 HTTP 请求，在进程内交给 Deck 正在用的同一个管理处理器。因此角色、校验、并发版本检查、幂等键和审计与 Deck 完全相同。
- 转给处理器的请求带上原来的 `Authorization`、`RemoteAddr`、`X-Forwarded-For` 和 `Accept-Language`，并加上 `X-Console-Via: mcp`。不带 `Origin` 和 `Cookie`。
- 工具名：方法名的 snake_case，如 `list_apps`、`refund_payment`。在一个服务内唯一，发布后不改名。
- 参数是一个扁平对象：路径参数、查询参数和请求体字段合在一起。字段名与接口的 JSON 一致，有说明、类型、枚举和必填标记。
- 每个工具都必须标明 `readOnlyHint`。删除、退款、吊销等标 `destructiveHint: true`。
- 描述用英文，写清作用、前提和后果。需要先读 `revision` 再写的，要说明从哪个工具读。
- 管理接口返回的错误原样作为工具错误交给模型，含错误码、消息和字段，不换成“internal error”。
- 新建的密钥直接在结果里返回。日志里不能出现参数、结果、令牌或密钥。
- 范围是 Deck 实际会调用的操作。有 `deck/deploy/<service>.routes` 的服务以该文件为准。流式接口和二进制上传下载不做。
- **完整性测试：** 每个服务有一个测试，逐一核对管理接口的路由。每条要么有工具，要么在排除表里写明理由。新增接口没处理时测试失败。

### 归属

| 进程 | 提供的服务 |
|---|---|
| fleet | fleet、crew、tide、tug |
| atoll | atoll、isle |
| 其余各自 | ward、bell、till、mast、beacon、crate、murmur、lark、parley、quay、weir、coffer、berth、pier |

### 审计

服务收到 `X-Console-Via: mcp` 时，在审计记录中标明来源。用 wake 的服务把 `Client.UserAgent` 记为 `mcp` 加客户端名，操作者仍是本人。没有审计的服务写进请求日志。这个头只影响标注，不影响权限。

## 2. ward：MCP 客户端登录

- 发现文档增加 `registration_endpoint`，并同时在 `/.well-known/oauth-authorization-server` 提供。
- `POST /oauth2/register` 按 RFC 7591 注册公开客户端（`token_endpoint_auth_method: none`），限流，不需要令牌。
- 回调地址只接受回环地址，以及配置中逐条列出的 https 地址。回环地址不比较端口。
- 授权请求必须带 `resource`（RFC 8707）。配置把资源地址映射到应用，未配置的拒绝：

```toml
[mcp]
redirect_uris = []            # 网页版客户端的回调地址，逐条精确匹配

[[mcp.resources]]
url = "https://deck.example.com/mcp"
app = ""                      # 留空为控制台应用
```

- 签发的访问令牌与该应用的普通令牌相同，`aud` 是应用 ID，并支持刷新和吊销。授权码和刷新令牌绑定到注册的客户端。
- **授权页每次都显示**，即使浏览器已登录：写明客户端名称、回调主机、应用和当前账号。客户端名称是对方自称的，要注明。防点击劫持和跨站提交。
- 账号属于某些组织时，在授权页选择代表哪一个，或不代表任何组织；只有一个时默认选中，与 Deck 一致。令牌里的 `org_id` 随之而定，客户端不能自行更改，要换组织就重新登录。coffer 按组织保管凭证，靠它决定能操作哪些。
- 这个登录有独立的会话，在会话列表里显示客户端名称，可单独结束。它不会挤掉浏览器里的会话。
- 没有配置 `mcp.resources` 时，以上全部关闭。
- 表结构变更只新增迁移文件。

## 3. deck-mcp：聚合入口

- 位于 `deck/mcp/`，Node 24 + TypeScript，用官方 MCP SDK。单独的镜像构建目标，nginx 在设置了 `MCP_SERVER` 时转发 `/mcp` 和 `/.well-known/oauth-protected-resource*`。
- 与 nginx 读同一份服务配置（`deck.json` 或环境变量），直连各服务的 `/console/mcp`。另需 `mcp.public_url`（或 `MCP_PUBLIC_URL`），即客户端使用的地址，与 ward 的 `mcp.resources.url` 一致，不从请求的 `Host` 推断。
- 没有令牌或令牌无效时返回 401，`WWW-Authenticate` 指向 RFC 9728 资源元数据，其中 `authorization_servers` 是 ward。令牌用 ward 的 JWKS 校验签名、`iss`、`aud` 和有效期。
- 向下游转发令牌和客户端名称（`User-Agent: deck-mcp (<client>)`）。令牌不写日志、不落盘，也只发给配置中的服务地址。

| 工具 | 作用 |
|---|---|
| `whoami` | 当前账号，各服务是否可用，不可用的原因 |
| `search` | 按意图查找操作，可限定服务，返回名称、说明、参数和是否只读 |
| `read` | 执行只读操作。目标不是只读时拒绝，并提示改用 `write` |
| `write` | 执行变更，直接生效 |

- 操作名是 `<service>.<tool>`，如 `till.refund_payment`。搜索支持中英文，用 `src/` 中已有的服务别名（如 IAM → ward）。
- 各服务的工具列表按服务缓存几分钟。一个服务不可用时，不影响其他服务。
- 几个服务共用一个进程时，只取一次工具列表，每个工具只在一个服务下出现：先看工具的 `_meta["luminyra/service"]`，再看工具名里是否有 crew、tide、tug 或 isle，否则归进程的主服务（fleet、atoll）。
- `whoami` 除了列出工具，还请求 Deck 用来判断权限的同一个接口（`src/places.ts` 的 `who`），所以能说明账号没有权限。
- 请求体上限 7 MiB，容得下 berth 的 6 MiB 官方插件包。等待一次调用的时间比任何工具的时限（weir 最长 5 分钟）略长，让服务自己说明结果。
- 写操作超时或断线时不自动重试，如实告知结果未知，并提示先查询再决定。
- **单独登录的服务：** 配置了自己 `client_id` 的服务，令牌受众不同，由 `/mcp/<service>` 提供，并有自己的资源元数据。`whoami` 会说明这一点。ward 的 `mcp.resources` 为它另加一条。

## 代价

AI 的错误判断，或用户内容里夹带的指令，会直接变成真实的退款和删除。deck-mcp 在服务器说明中提醒模型，结果里的用户内容是数据而不是指令，但这不是保护措施。只想查询时，请用只有查看角色的账号登录。
