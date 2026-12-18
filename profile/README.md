<a href="https://social-api.ai"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/banner-dark.svg"><img src="./assets/page/banner-light.svg" alt="SocialAPI.ai: the unified social media API to publish and reply. The marks of 13 platforms are wired into one SocialAPI.ai hub." width="846"></picture></a>

<p align="center">
<a href="https://social-api.ai">Website</a> | <a href="https://docs.social-api.ai">Docs</a> | <a href="https://docs.social-api.ai/quickstart">Quickstart</a> | <a href="https://app.social-api.ai">Dashboard</a> | <a href="https://status.social-api.ai">Status</a> | <a href="https://www.linkedin.com/company/socialapi-ai">LinkedIn</a>
</p>

Publish and reply to every comment, DM, mention and review across 13 platforms. One REST API and a native MCP server for developers, AI agents and agencies.

## Coverage

<a href="https://docs.social-api.ai/platforms/overview"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/coverage/coverage-dark.svg"><img src="./assets/coverage/coverage-light.svg" alt="What each of the 13 platforms supports: publishing, scheduling, comments, replies, DMs, mentions, reviews, analytics and automations" width="846"></picture></a>

## Quick start

Get an API key at [app.social-api.ai](https://app.social-api.ai) and export it:

```bash
export SOCAPI_KEY=...
```

List your connected accounts. A new account has none yet:

```bash
curl https://api.social-api.ai/v1/accounts -H "Authorization: Bearer $SOCAPI_KEY"
```

```json
{ "data": [], "count": 0 }
```

Once you have connected an account ([quickstart](https://docs.social-api.ai/quickstart)), one request publishes a post to it:

```bash
curl -X POST https://api.social-api.ai/v1/posts \
  -H "Authorization: Bearer $SOCAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Hello from SocialAPI!",
    "media": [{ "source_type": "url", "source": "https://cdn.example.com/launch.jpg" }],
    "platform_data": { "instagram": { "content_type": "feed" } },
    "publish_now": true,
    "targets": [{ "account_id": "acc_01HZ9X3Q4R5M6N7P8V2K0W1J" }]
  }'
```

### For AI agents

Add the MCP server to your agent:

```text
https://api.social-api.ai/mcp
```

Or install the agent skills, or the Claude Code plugin:

```bash
npx skills add SocialAPI-AI/socialapi-agent
```

```text
/plugin install socialapi --marketplace SocialAPI-AI/socialapi-agent
```

## SDKs and tools

<p>
<a href="https://github.com/SocialAPI-AI/socialapi-python"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-python-dark.svg"><img src="./assets/page/card-python-light.svg" alt="Python SDK, socialapi-python" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/socialapi-go"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-go-dark.svg"><img src="./assets/page/card-go-light.svg" alt="Go SDK, socialapi-go" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/socialapi-typescript"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-typescript-dark.svg"><img src="./assets/page/card-typescript-light.svg" alt="TypeScript SDK, coming soon, socialapi-typescript" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/socialapi-dotnet"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-dotnet-dark.svg"><img src="./assets/page/card-dotnet-light.svg" alt=".NET SDK, coming soon, socialapi-dotnet" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/socialapi-java"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-java-dark.svg"><img src="./assets/page/card-java-light.svg" alt="Java SDK, coming soon, socialapi-java" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/socialapi-rust"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-rust-dark.svg"><img src="./assets/page/card-rust-light.svg" alt="Rust SDK, coming soon, socialapi-rust" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/socialapi-cli"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-cli-dark.svg"><img src="./assets/page/card-cli-light.svg" alt="CLI, socialapi-cli" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/socialapi-agent"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-agent-dark.svg"><img src="./assets/page/card-agent-light.svg" alt="Agent skills and plugin, socialapi-agent" width="276" height="120"></picture></a>
<a href="https://github.com/SocialAPI-AI/n8n-nodes-socialapi"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/page/card-n8n-dark.svg"><img src="./assets/page/card-n8n-light.svg" alt="n8n node, n8n-nodes-socialapi" width="276" height="120"></picture></a>
</p>

| | Install |
| --- | --- |
| [Python](https://github.com/SocialAPI-AI/socialapi-python) | `pip install socialapi` |
| [Go](https://github.com/SocialAPI-AI/socialapi-go) | `go get github.com/SocialAPI-AI/socialapi-go` |
| [TypeScript](https://github.com/SocialAPI-AI/socialapi-typescript) | `npm install socialapi` **Coming soon** |
| [.NET](https://github.com/SocialAPI-AI/socialapi-dotnet) | `dotnet add package SocialAPI.Sdk` **Coming soon** |
| [Java](https://github.com/SocialAPI-AI/socialapi-java) | **Coming soon** |
| [Rust](https://github.com/SocialAPI-AI/socialapi-rust) | **Coming soon** |
| [CLI](https://github.com/SocialAPI-AI/socialapi-cli) | `npm install -g socialapi-cli` |
| [Agent skills and plugin](https://github.com/SocialAPI-AI/socialapi-agent) | `npx skills add SocialAPI-AI/socialapi-agent` |
| [n8n node](https://github.com/SocialAPI-AI/n8n-nodes-socialapi) | `n8n-nodes-socialapi`, from Community nodes in n8n |
| [Docs](https://github.com/SocialAPI-AI/docs) | Read them at [docs.social-api.ai](https://docs.social-api.ai) |

---

<p align="center">
<a href="https://docs.social-api.ai">Docs</a> | <a href="https://status.social-api.ai">Status page</a> | <a href="mailto:contact@social-api.ai">contact@social-api.ai</a>
</p>
