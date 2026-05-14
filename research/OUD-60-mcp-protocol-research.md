# OUD-60 — MCP Protocol Research

**Ticket:** OUD-60 — [Research] MCP protocol spec and server design patterns  
**Assignee:** Haroon  
**Date:** 2026-05-13  
**Status:** Complete (v4 — corrected per third cross-agent review)

---

## Revision Notes

**v2** — Eight issues from first cross-agent review corrected:

| # | Issue | Fix |
|---|-------|-----|
| 1 | Zed listed as resource-capable | Rewritten: Tools+Prompts only, not HTTP-capable |
| 2 | Claude Code config file path wrong | Corrected to `.mcp.json` / `~/.claude.json` |
| 3 | Codex bearer token field name wrong | Corrected to `bearer_token_env_var` |
| 4 | SDK class name wrong | Corrected to `StreamableHTTPServerTransport` |
| 5 | Session handling unsafe | Rewritten to stateless mode |
| 6 | Security validates Host only | Origin validation added |
| 7 | No auth on `/contexts` | Bearer token required by default |
| 8 | URI scheme wrong | Corrected to `capture-context://{id}` (hostname) |

**v3** — Five issues from second cross-agent review corrected:

| # | Issue | Fix |
|---|-------|-----|
| 9 | Zed marked stdio-only — Zed does support HTTP `url` | Zed restored to in-scope; config corrected to `url` + `headers` |
| 10 | Stateless transport cannot be reused — SDK line 140 throws | Session handling rewritten to stateful per-session transport map |
| 11 | `/mcp` reads left open despite sensitive conversation data | Bearer auth now required on `/mcp` too; client header config documented |
| 12 | Chrome extension `Origin` missing from allowlist; `host_permissions` gap | `chrome-extension://` pattern added; manifest.json gap documented |
| 13 | POST body uses `platform` — shared type `CapturedContext` uses `source` | All references corrected to `source: Platform`; rename recommendation noted |

**v4** — Two issues from third cross-agent review corrected:

| # | Issue | Fix |
|---|-------|-----|
| 14 | `Protocol.connect()` throws if called twice — "shared Server, many transports" is invalid (verified `protocol.js:217`) | Architecture corrected to one `Server` + one `Transport` per session; session map stores `{ server, transport }`; `sendResourceListChanged()` iterates all session servers |
| 15 | Client config examples missing auth headers — would fail against proposed server | `"headers": { "Authorization": "Bearer YOUR_TOKEN" }` added to all six client configs (Claude Code, Codex, Cursor, Windsurf, VS Code, Zed) |

---

## Executive Summary

The MCP server for Capture Context must be a **client-agnostic local HTTP daemon** running on `127.0.0.1`. It serves captured conversation contexts to any MCP-compatible client — Claude Code, OpenAI Codex CLI, Cursor, Windsurf, VS Code — without being coupled to any single tool. The Chrome extension POSTs captured contexts to the same HTTP server. **Transport choice: Streamable HTTP** (stdio is ruled out for the daemon; SSE is deprecated).

**Zed:** Zed supports HTTP URL-based MCP servers and is in scope — but only for Tools and Prompts, not Resources. Zed users get `get_latest`, `list_contexts`, `get_context`, and the `continue_from_latest_context` prompt. They cannot browse the resource list. Tools are promoted to first-class across all clients for this reason — they are the lowest-common-denominator access pattern that works everywhere.

---

## 1. MCP Protocol Specification

### 1.1 Wire Protocol

MCP is built on **JSON-RPC 2.0** over a transport layer. Every interaction — capability negotiation, resource listing, resource reading, tool calls — is a JSON-RPC request/response pair. The protocol is stateless at the message level; sessions are managed by the transport layer.

### 1.2 Initialization & Capability Negotiation

Every connection starts with a handshake. The client sends `initialize`, declaring what it supports. The server responds with what it exposes:

```json
{
  "protocolVersion": "2025-11-25",
  "capabilities": {
    "resources": {
      "listChanged": true
    },
    "tools": {},
    "prompts": {}
  },
  "serverInfo": {
    "name": "capture-context",
    "version": "0.1.0"
  }
}
```

We declare all three capabilities. Clients that don't support a capability (e.g. Zed ignoring `resources`) simply skip those protocol methods — the server is not penalised for advertising more than a client uses.

We do **not** declare `subscribe` — captured contexts are immutable after creation, so per-resource change subscriptions add no value.

### 1.3 The Three Primitives

| Primitive | Who controls it | Purpose |
|-----------|----------------|---------|
| **Resources** | Application/host | Read-only data attached as context for the model |
| **Tools** | LLM model | Callable functions the model decides to invoke |
| **Prompts** | User | Reusable parameterized prompt templates |

We implement all three, with Tools as first-class alongside Resources:

- **Resources** — expose each captured context as a readable resource for clients with resource UX (Claude Code, Cursor, Codex, VS Code)
- **Tools** — `get_latest`, `list_contexts`, `get_context`, `delete_context` — usable by any client that supports Tools (including clients with weak or no resource UX)
- **Prompts** — `continue_from_latest_context` — a reusable prompt template that loads the latest context and asks the LLM to pick up from it

### 1.4 Resources — Full Specification

**Declaring the capability:**
```json
{
  "capabilities": {
    "resources": { "listChanged": true }
  }
}
```

**Listing resources — `resources/list`:**

Request:
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "resources/list",
  "params": { "cursor": "optional-pagination-cursor" }
}
```

Response:
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "resources": [
      {
        "uri": "capture-context://f47ac10b-58cc-4372-a567-0e02b2c3d479",
        "name": "claude.ai — 2026-05-13 14:30 UTC",
        "description": "47 messages → 12 extracted. Method: gemini-nano.",
        "mimeType": "text/markdown",
        "annotations": {
          "audience": ["assistant"],
          "priority": 1.0,
          "lastModified": "2026-05-13T14:30:00Z"
        }
      }
    ],
    "nextCursor": null
  }
}
```

**Reading a resource — `resources/read`:**

Request:
```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "resources/read",
  "params": { "uri": "capture-context://f47ac10b-58cc-4372-a567-0e02b2c3d479" }
}
```

Response:
```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "contents": [
      {
        "uri": "capture-context://f47ac10b-58cc-4372-a567-0e02b2c3d479",
        "mimeType": "text/markdown",
        "text": "# Captured Context\n\n## Metadata\n..."
      }
    ]
  }
}
```

**Resource content types:**
- `text` — string content (our markdown output)
- `blob` — base64-encoded binary (not needed for our use case)

**URI scheme:**
```
capture-context://{uuid}
```
The context ID occupies the **hostname** position. `new URL(uri).hostname` returns the ID directly. This matches the existing parsing in `resources.ts:35` (`id = parsed.hostname`). Do **not** use `capture-context://contexts/{id}` — that would require `parsed.pathname` and is inconsistent with existing code.

**list_changed notification** (sent when the extension pushes a new context):
```json
{
  "jsonrpc": "2.0",
  "method": "notifications/resources/list_changed"
}
```

**Standard error codes:**
| Code | Meaning |
|------|---------|
| `-32002` | Resource not found |
| `-32603` | Internal server error |

### 1.5 Tools — What We Expose

| Tool | Description | Destructive? |
|------|-------------|-------------|
| `list_contexts` | List all stored contexts with metadata (source, timestamp, method, message counts) | No |
| `get_context` | Fetch a specific context's full markdown by ID | No |
| `get_latest` | Fetch the most recently captured context's full markdown | No |
| `delete_context` | Delete a context by ID | **Yes** — mark clearly in tool description |

Tools are model-invoked. A developer saying "load my latest captured context" causes the LLM to call `get_latest` without needing to know any URI. This is the primary access pattern for all clients, including those with weak resource UI.

### 1.6 Prompts — What We Expose

| Prompt | Parameters | Purpose |
|--------|-----------|---------|
| `continue_from_latest_context` | none | Loads the latest captured context and instructs the LLM to continue the conversation from where it left off |

Prompts are user-invoked — they appear in the client's slash-command or prompt palette.

---

## 2. Transport Recommendation: Streamable HTTP

### 2.1 The Three Transports

| Transport | Status | How it works |
|-----------|--------|-------------|
| **stdio** | Active | Server spawned as subprocess by client. Communication over stdin/stdout. |
| **SSE** | **Deprecated** since spec 2025-03-26 | HTTP with Server-Sent Events. Replaced by Streamable HTTP. |
| **Streamable HTTP** | **Current standard** (spec 2025-11-25) | Independent HTTP process. Clients connect over HTTP. Handles both GET (SSE stream) and POST (JSON-RPC). |

### 2.2 Why stdio is Wrong for Our Use Case

stdio requires each client to spawn the server as its own child process:

1. Each client launches a **separate server instance** — contexts in one instance are invisible to the others
2. The Chrome extension **cannot POST to a subprocess** — no HTTP port, no URL
3. Config must be duplicated in every client's config file with the full binary path
4. Three AI tools open = three isolated server processes running simultaneously

**Verdict: stdio is architecturally incompatible with our multi-client + Chrome extension requirement.**

### 2.3 Why Streamable HTTP is Correct

Streamable HTTP runs the server as **one independent process** on `127.0.0.1:PORT`:

1. **One process, all clients** — every AI tool connects to the same running server, sees the same contexts
2. **Chrome extension can POST** — standard HTTP, same as any REST endpoint
3. **Configuration is simple** — each client points at `http://127.0.0.1:3456/mcp` once
4. **Standard and forward-compatible** — SSE is deprecated; Streamable HTTP is the current MCP standard

**Verdict: Streamable HTTP at `http://127.0.0.1:3456/mcp` is the correct transport.**

### 2.4 Port Selection

Default port: **3456**. Avoids common conflicts (3000 = dev servers, 5432 = postgres, 8080 = proxies). Configurable via `CAPTURE_CONTEXT_PORT` environment variable.

---

## 3. Per-Client Configuration Guide

All HTTP-capable clients point at: `http://127.0.0.1:3456/mcp`

### 3.1 Claude Code

**Config file:** `.mcp.json` (project-scoped, checked into repo) or `~/.claude.json` (user-scoped global).  
**Not** `claude_desktop_config.json` — that is Claude Desktop, a separate application.

```json
{
  "mcpServers": {
    "capture-context": {
      "type": "http",
      "url": "http://127.0.0.1:3456/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

The `type` field accepts `"http"` or `"streamable-http"` (aliases — both work).

**Via CLI (preferred):**
```bash
claude mcp add --transport http \
  --header "Authorization: Bearer YOUR_TOKEN" \
  capture-context http://127.0.0.1:3456/mcp
```

**Scopes:**
```bash
claude mcp add --transport http --scope project \
  --header "Authorization: Bearer YOUR_TOKEN" \
  capture-context http://127.0.0.1:3456/mcp  # writes .mcp.json

claude mcp add --transport http --scope user \
  --header "Authorization: Bearer YOUR_TOKEN" \
  capture-context http://127.0.0.1:3456/mcp  # writes ~/.claude.json
```

**Verify:**
```bash
claude mcp list
```

### 3.2 OpenAI Codex CLI

**Config file:** `~/.codex/config.toml` (global) or `.codex/config.toml` (project-scoped, trusted projects only).

```toml
[mcp_servers.capture-context]
url = "http://127.0.0.1:3456/mcp"
bearer_token_env_var = "CAPTURE_CONTEXT_TOKEN"
```

Note: `type = "http"` is implicit for HTTP URLs in Codex — the field is not required. The `bearer_token_env_var` field (not `bearer_token_env`) names the environment variable Codex reads to send `Authorization: Bearer <token>` on every request; `/mcp` requires this header (see §6).

**Via CLI:**
```bash
codex mcp add capture-context --url http://127.0.0.1:3456/mcp
```
After adding, edit `~/.codex/config.toml` to add the `bearer_token_env_var` line above — the `codex mcp add` command does not expose a flag for this field.

### 3.3 Cursor

**Config file:** `.cursor/mcp.json` (project-scoped) or `~/.cursor/mcp.json` (global).

```json
{
  "mcpServers": {
    "capture-context": {
      "url": "http://127.0.0.1:3456/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

**Via Settings:** Settings → Tools & MCP → New MCP Server → enter URL.

### 3.4 Windsurf

**Config file:** `~/.codeium/windsurf/mcp_config.json`

```json
{
  "mcpServers": {
    "capture-context": {
      "serverUrl": "http://127.0.0.1:3456/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

Note: Windsurf uses `serverUrl` (not `url`).

**Via UI:** MCP icon (top-right of Cascade panel) → Configure → edit file.

### 3.5 VS Code (GitHub Copilot)

**Config file:** `.vscode/mcp.json` (workspace-scoped).

```json
{
  "servers": {
    "capture-context": {
      "type": "http",
      "url": "http://127.0.0.1:3456/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

### 3.6 Zed

**Config file:** `~/.config/zed/settings.json` (global) under `context_servers`.

```json
{
  "context_servers": {
    "capture-context": {
      "url": "http://127.0.0.1:3456/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

**Supported primitives:** Tools and Prompts **only** — not Resources. Zed users cannot browse the `resources/list` endpoint. They access captured contexts exclusively via tools (`get_latest`, `list_contexts`, `get_context`) and the `continue_from_latest_context` prompt.

This is why Tools must be first-class, not an afterthought. Zed is a supported client — it just takes a different code path through the server.

### 3.7 Summary Table

| Client | Config file | Key field | Resources? | Tools? |
|--------|-------------|-----------|-----------|--------|
| Claude Code | `.mcp.json` / `~/.claude.json` | `"type": "http"`, `"url"` | Yes | Yes |
| Codex CLI | `~/.codex/config.toml` | `url` | Yes | Yes |
| Cursor | `.cursor/mcp.json` | `"url"` | Yes | Yes |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` | `"serverUrl"` | Yes | Yes |
| VS Code | `.vscode/mcp.json` | `"type": "http"`, `"url"` | Yes | Yes |
| Zed | `settings.json` → `context_servers` | `"url"`, `"headers"` | **No** | Yes |

---

## 4. MCP TypeScript SDK — Primitives and Patterns

**Package:** `@modelcontextprotocol/sdk@1.29.0` (installed in this repo)

### 4.1 Correct Class Name

The server transport class in SDK 1.29.0 is:

```typescript
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
```

**Not** `NodeStreamableHTTPServerTransport` — that name does not exist in this SDK version. Verified from installed type definitions at:
`node_modules/.pnpm/@modelcontextprotocol+sdk@1.29.0_zod@4.4.3/.../server/streamableHttp.d.ts`

### 4.2 Server Initialization

The existing `resources.ts` uses the low-level `Server` class directly. For OUD-66, either approach is valid — low-level `Server` (as already scaffolded) or high-level `McpServer`. Low-level is more explicit and consistent with the current codebase.

**High-level McpServer (simpler, for reference):**
```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

const server = new McpServer({
  name: 'capture-context',
  version: '0.1.0',
}, {
  instructions: 'Use get_latest to retrieve the most recent captured conversation context, or list_contexts to browse all available contexts.',
});
```

**Low-level Server (consistent with existing scaffolding):**
```typescript
import { Server } from '@modelcontextprotocol/sdk/server/index.js';

const server = new Server(
  { name: 'capture-context', version: '0.1.0' },
  { capabilities: { resources: { listChanged: true }, tools: {}, prompts: {} } },
);
```

### 4.3 Transport Setup — One Server Instance Per Session (Required)

Two SDK constraints combine to determine the correct architecture:

**Constraint 1** — `webStandardStreamableHttp.js:140`: stateless transports cannot be reused across requests.
> `"Stateless transport cannot be reused across requests. Create a new transport per request."`

**Constraint 2** — `protocol.js:217`: `Protocol.connect()` (which `Server` extends) throws if called a second time on the same instance.
> `"Already connected to a transport. Call close() before connecting to a new transport, or use a separate Protocol instance per connection."`

These two constraints together mean: **one `Server` instance and one `StreamableHTTPServerTransport` instance per MCP session.** A shared `Server` connected to many transports is not possible in this SDK version.

**Correct pattern:**

```typescript
import { randomUUID } from 'crypto';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

// Session map stores both server and transport per session
type Session = { server: Server; transport: StreamableHTTPServerTransport };
const sessions = new Map<string, Session>();

function createSession(): Session {
  // Fresh Server instance per session — cannot reuse across connect() calls
  const server = new Server(
    { name: 'capture-context', version: '0.1.0' },
    { capabilities: { resources: { listChanged: true }, tools: {}, prompts: {} } },
  );

  // Register handlers on this session's server instance.
  // All instances share the same underlying storage module.
  registerResources(server); // reads from storage.ts
  registerTools(server);     // reads from storage.ts
  registerPrompts(server);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
  });

  return { server, transport };
}

app.all('/mcp', requireToken, async (req, res) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;

  if (sessionId && sessions.has(sessionId)) {
    // Resume existing session
    await sessions.get(sessionId)!.transport.handleRequest(req, res, req.body);
    return;
  }

  // New session — create fresh server + transport pair
  const { server, transport } = createSession();

  transport.onclose = () => {
    if (transport.sessionId) sessions.delete(transport.sessionId);
  };

  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);

  if (transport.sessionId) sessions.set(transport.sessionId, { server, transport });
});
```

**`listChanged` broadcast on new context POST:**

Since each session has its own `Server` instance, `sendResourceListChanged()` must be called on each active session's server:

```typescript
app.post('/contexts', requireToken, async (req, res) => {
  const id = randomUUID();
  await storage.saveContext({ id, ...req.body });

  // Notify every active MCP session
  await Promise.all(
    [...sessions.values()].map(({ server }) => server.sendResourceListChanged()),
  );

  res.json({ id, uri: `capture-context://${id}` });
});
```

**Graceful shutdown:**

```typescript
process.on('SIGINT', async () => {
  httpServer.close();
  await Promise.all([...sessions.values()].map(({ transport }) => transport.close()));
  process.exit(0);
});
```

### 4.4 Tool Registration (low-level)

```typescript
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'get_latest',
      description: 'Retrieve the most recently captured conversation context as markdown.',
      inputSchema: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'list_contexts',
      description: 'List all stored contexts with metadata (source, timestamp, method, message counts).',
      inputSchema: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'get_context',
      description: 'Fetch a specific captured context by ID.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Context UUID' } },
        required: ['id'],
      },
    },
    {
      name: 'delete_context',
      description: 'Delete a captured context by ID. This is permanent and cannot be undone.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Context UUID to delete' } },
        required: ['id'],
      },
    },
  ],
}));
```

### 4.5 Full HTTP Server Wiring

See Section 4.3 for the session management pattern. The complete server entry point:

```typescript
import express from 'express';
import { randomUUID } from 'crypto';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { CapturedContext } from '@capture-context/types';
import { storage } from './storage.js';
import { registerResources } from './resources.js';
import { registerTools, registerPrompts } from './tools.js';

const PORT  = parseInt(process.env.CAPTURE_CONTEXT_PORT ?? '3456', 10);
const TOKEN = process.env.CAPTURE_CONTEXT_TOKEN ?? await readOrGenerateToken();

const app = express();
app.use(express.json());

// DNS rebinding protection — required on every request
const ALLOWED_ORIGINS = /^(null|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|chrome-extension:\/\/[a-z]{32})$/;
const ALLOWED_HOSTS   = /^(localhost|127\.0\.0\.1)(:\d+)?$/;

app.use((req, res, next) => {
  const origin = req.headers.origin ?? '';
  const host   = req.headers.host   ?? '';
  if (origin && !ALLOWED_ORIGINS.test(origin)) { res.status(403).json({ error: 'Forbidden: invalid Origin' }); return; }
  if (!ALLOWED_HOSTS.test(host))               { res.status(403).json({ error: 'Forbidden: invalid Host' });   return; }
  next();
});

// Bearer token required on all endpoints
const requireToken = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.status(401).json({ error: 'Unauthorized' }); return; }
  next();
};

// Session map — one { server, transport } pair per MCP client session
type Session = { server: Server; transport: StreamableHTTPServerTransport };
const sessions = new Map<string, Session>();

function createSession(): Session {
  const server = new Server(
    { name: 'capture-context', version: '0.1.0' },
    { capabilities: { resources: { listChanged: true }, tools: {}, prompts: {} } },
  );
  registerResources(server);
  registerTools(server);
  registerPrompts(server);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => randomUUID() });
  return { server, transport };
}

app.all('/mcp', requireToken, async (req, res) => {
  const sid = req.headers['mcp-session-id'] as string | undefined;
  if (sid && sessions.has(sid)) {
    await sessions.get(sid)!.transport.handleRequest(req, res, req.body);
    return;
  }
  const { server, transport } = createSession();
  transport.onclose = () => { if (transport.sessionId) sessions.delete(transport.sessionId); };
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
  if (transport.sessionId) sessions.set(transport.sessionId, { server, transport });
});

// Chrome extension POST — `source` matches CapturedContext shared type (not `platform`)
app.post('/contexts', requireToken, async (req, res) => {
  const id = randomUUID();
  const ctx: CapturedContext = { id, ...req.body };
  await storage.saveContext(ctx);
  // Broadcast to every active session's server instance
  await Promise.all([...sessions.values()].map(({ server }) => server.sendResourceListChanged()));
  res.json({ id, uri: `capture-context://${id}` });
});

const httpServer = app.listen(PORT, '127.0.0.1', () => {
  console.log(`Capture Context MCP server on http://127.0.0.1:${PORT}`);
  console.log('Auth token loaded (value redacted).');
});

process.on('SIGINT', async () => {
  httpServer.close();
  await Promise.all([...sessions.values()].map(({ transport }) => transport.close()));
  process.exit(0);
});
```

---

## 5. Security Model for a Local HTTP MCP Server

### 5.1 Threat Surface

| Threat | Vector |
|--------|--------|
| Malicious local processes | Any process on the machine can hit `127.0.0.1:PORT` |
| DNS rebinding | A website rebinds its domain to `127.0.0.1`, then the browser makes cross-origin requests to our server |
| Path traversal | A crafted context ID like `../../etc/passwd` escapes the storage directory |
| Data exfiltration | LLM conversation data captured from the browser is sensitive — weak auth means any local process can read it |

### 5.2 Mitigations

**1. Bind to loopback only:**
```typescript
app.listen(PORT, '127.0.0.1'); // NOT '0.0.0.0'
```

**2. Validate both Origin AND Host headers (DNS rebinding protection):**

The MCP Streamable HTTP transport spec (2025-11-25) states servers **MUST** validate the `Origin` header. Host validation alone is insufficient — an attacker's page can set arbitrary headers via `fetch()`. Both must be checked.

The Origin allowlist must include **four** patterns:
- `null` — opaque/file:// origins (extension popup in some browsers)
- `http(s)://localhost` — browser devtools or local web clients
- `http(s)://127.0.0.1` — loopback fetch
- `chrome-extension://<id>` — **MV3 extension service worker or popup** making fetch requests to `127.0.0.1:3456`. Without this, the extension's POST to `/contexts` will be rejected.

```typescript
const ALLOWED_ORIGINS = /^(null|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|chrome-extension:\/\/[a-z]{32})$/;
const ALLOWED_HOSTS   = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
```

**3. Bearer token required on ALL endpoints (`/mcp` and `/contexts`):**

Captured LLM conversations are sensitive — they contain the user's full reasoning chains and code. Leaving `/mcp` open while only protecting `/contexts` means any local process can read all captured conversations via `resources/read`.

For a privacy-first product, both endpoints require a bearer token. The token is auto-generated on first run and stored at `~/.capture-context/token`.

```typescript
const TOKEN = process.env.CAPTURE_CONTEXT_TOKEN ?? await readOrGenerateToken();
// Applied to both /mcp and /contexts via requireToken middleware
```

**Client header configuration for `/mcp` auth:**

Each MCP client must be configured to send the token:

| Client | Header config |
|--------|--------------|
| Claude Code | `claude mcp add --transport http --header "Authorization: Bearer TOKEN" capture-context http://127.0.0.1:3456/mcp` |
| Codex CLI | `[mcp_servers.capture-context]` → `bearer_token_env_var = "CAPTURE_CONTEXT_TOKEN"` |
| Cursor | `"headers": { "Authorization": "Bearer TOKEN" }` in `.cursor/mcp.json` |
| Windsurf | `"headers": { "Authorization": "Bearer TOKEN" }` in `mcp_config.json` |
| Zed | `"headers": { "Authorization": "Bearer TOKEN" }` in `context_servers` config |

**4. URI path validation (assertSafeId — already in storage.ts):**

The `SAFE_ID_RE = /^[a-zA-Z0-9._-]+$/` check in `resources.ts:8` prevents path traversal. UUID v4 values always pass this check; crafted values like `../../etc/passwd` do not.

**5. Storage isolation:**

The server only reads/writes `~/.capture-context/contexts/`. No filesystem access beyond this directory, no subprocess spawning, no outbound network calls.

**6. Context auto-expiry (24h default):**

Limits the exposure window. Configurable via `CAPTURE_CONTEXT_TTL_HOURS`.

### 5.3 Security Summary

| Threat | Mitigation |
|--------|-----------|
| External network access | Bind to `127.0.0.1` only |
| DNS rebinding via browser | Validate both `Origin` AND `Host` headers |
| Extension blocked from posting | `chrome-extension://[a-z]{32}` in Origin allowlist |
| Malicious local process reading contexts | Bearer token on **both** `/mcp` and `/contexts` |
| Path traversal via crafted context ID | `assertSafeId()` / `SAFE_ID_RE` in `resources.ts` |
| Long-lived sensitive data | 24h auto-expiry |
| Extension missing network permission | `http://127.0.0.1:3456/*` required in `manifest.json` `host_permissions` |

---

## 6. Reference Implementations (MCP Reference Servers)

### 6.1 `@modelcontextprotocol/server-filesystem`
**GitHub:** https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem  
**What it does:** Exposes local filesystem files as MCP Resources with configurable allowed directories. Implements `resources/list`, `resources/read`, and file manipulation tools.  
**Why study it:** Closest to our use case — local files served as resources with access control. The allowed-paths pattern maps directly to our `~/.capture-context/contexts/` restriction. ~400 lines of TypeScript.

### 6.2 `@modelcontextprotocol/server-memory`
**GitHub:** https://github.com/modelcontextprotocol/servers/tree/main/src/memory  
**What it does:** Knowledge graph persisted to a local JSON file, exposed as both Resources and Tools.  
**Why study it:** Shows the pattern of Resources (read the graph) + Tools (modify entities) on a locally-persisted store — directly analogous to our Resources (read contexts) + Tools (get_latest, delete_context).

### 6.3 `@modelcontextprotocol/server-everything`
**GitHub:** https://github.com/modelcontextprotocol/servers/tree/main/src/everything  
**What it does:** Comprehensive reference/test server implementing every MCP primitive: resources, resource templates, tools, prompts, subscriptions, pagination, notifications.  
**Why study it:** Use this to verify that Claude Code, Codex, and Cursor can connect to an MCP server correctly before our own server is built. Also the definitive reference for correct `listChanged` notification implementation.

### 6.4 `ferrants/mcp-streamable-http-typescript-server` (Community)
**GitHub:** https://github.com/ferrants/mcp-streamable-http-typescript-server  
**What it does:** Minimal TypeScript starter for a Streamable HTTP MCP server — just the transport wiring, no extra features.  
**Why study it:** Closest to our HTTP daemon setup. Shows `StreamableHTTPServerTransport` initialization, Express routing for `/mcp`, session management options, and graceful shutdown.

---

## 7. Resource Schema (Aligned with Existing Code)

### 7.1 URI Scheme

```
capture-context://{uuid}
```

The UUID occupies the **hostname** position. Parsing: `new URL(uri).hostname` returns the ID. This is consistent with `resources.ts:35` in the current codebase:

```typescript
id = parsed.hostname; // existing code — do not change to pathname
```

### 7.2 Resource Listing Entry

```json
{
  "uri": "capture-context://f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "name": "claude.ai — 2026-05-13 14:30 UTC",
  "description": "47 messages → 12 extracted. Method: gemini-nano.",
  "mimeType": "text/markdown",
  "annotations": {
    "audience": ["assistant"],
    "priority": 1.0,
    "lastModified": "2026-05-13T14:30:00Z"
  }
}
```

### 7.3 Resource Content

```json
{
  "uri": "capture-context://f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "mimeType": "text/markdown",
  "text": "# Captured Context\n\n## Metadata\n- Source: claude.ai\n..."
}
```

### 7.4 Storage Layout

```
~/.capture-context/
├── token                  ← bearer token for both /mcp and /contexts
└── contexts/
    └── {uuid}/
        ├── meta.json      ← id, source, method, capturedAt, expiresAt, totalMessages, extractedMessages
        └── context.md     ← full markdown content
```

`meta.json` (matches `CapturedContext` shared type — `source`, not `platform`):
```json
{
  "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "source": "claude",
  "method": "gemini-nano",
  "capturedAt": "2026-05-13T14:30:00Z",
  "expiresAt": "2026-05-14T14:30:00Z",
  "totalMessages": 47,
  "extractedMessages": 12
}
```

### 7.5 Chrome Extension POST Payload

**Endpoint:** `POST http://127.0.0.1:3456/contexts`  
**Header:** `Authorization: Bearer {token}`

**Extension `manifest.json` requirement:** `http://127.0.0.1:3456/*` must be added to `host_permissions`. The current `manifest.json` only lists `https://claude.ai/*`, `https://chatgpt.com/*`, and `https://gemini.google.com/*` — this omission would silently block the POST. Flag for OUD-66.

Request body (field names match `CapturedContext` shared type exactly — `source`, not `platform`):
```json
{
  "source": "claude",
  "method": "gemini-nano",
  "capturedAt": "2026-05-13T14:30:00Z",
  "totalMessages": 47,
  "extractedMessages": 12,
  "markdown": "# Captured Context\n\n..."
}
```

Note: `CapturedContext.source` is typed as `Platform = 'claude' | 'chatgpt' | 'gemini' | 'unknown'` in `shared/types/src/index.ts:1,13`. The field is named `source` throughout the shared type — the research previously used `platform` incorrectly. If `source` is confusing in future (it could mean source URL), OUD-66 may rename it to `platform` with a shared type update.

Response:
```json
{
  "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "uri": "capture-context://f47ac10b-58cc-4372-a567-0e02b2c3d479"
}
```

---

## 8. Open Questions for OUD-66 Implementation

| Question | Status | Notes |
|----------|--------|-------|
| Token bootstrap UX | **Open** | Auto-generate on first run vs require explicit `--token` flag |
| Port conflict handling | **Open** | Auto-increment to next available port vs fail with clear message |
| `/mcp` auth | **Decided** | Bearer token required on all endpoints including `/mcp` — see Section 5 |
| `listChanged` timing | **Open** | Notify immediately on POST vs short debounce for burst captures |
| `npx` entrypoint | **Open** | Must support `npx capture-context-mcp` for zero-install run (OUD-69 requirement) |
| Zed HTTP support | **Decided** | Zed supports HTTP `url` config — already in scope via Tools + Prompts, see Section 3.6 |

---

## Acceptance Criteria Check

| Criterion | Status |
|-----------|--------|
| MCP spec reviewed and summarized | ✅ Section 1 |
| HTTP transport chosen and justified against stdio for multi-client use case | ✅ Section 2 |
| Per-client connection config documented for all target tools | ✅ Section 3 (Claude Code, Codex, Cursor, Windsurf, VS Code, Zed — all with correct config) |
| Resource schema drafted | ✅ Section 7 (URI aligned with `resources.ts`; fields aligned with `CapturedContext` shared type) |
| At least 3 reference implementations identified | ✅ Section 6 (filesystem, memory, everything + community starter) |
| Client-agnostic: Tools and Prompts promoted as first-class | ✅ Sections 1.5, 1.6 — required for Zed and clients with weak resource UX |
| Session handling safe to hand to OUD-66 | ✅ Section 4.3 — stateful per-session transport map with `listChanged` broadcast |
| Security complete | ✅ Section 5 — Origin + Host validation, `chrome-extension://` allowlist, token on all endpoints, manifest gap flagged |

---

## Sources

- [MCP Specification — 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25)
- [MCP Transport Spec — Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [MCP Resources Spec](https://modelcontextprotocol.io/docs/concepts/resources)
- [MCP TypeScript SDK — GitHub](https://github.com/modelcontextprotocol/typescript-sdk)
- [MCP TypeScript SDK — Server Docs](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md)
- [MCP TypeScript SDK — npm @1.29.0](https://www.npmjs.com/package/@modelcontextprotocol/sdk)
- [MCP Reference Servers](https://modelcontextprotocol.io/examples)
- [MCP Servers Repository](https://github.com/modelcontextprotocol/servers)
- [Claude Code MCP Docs](https://code.claude.com/docs/en/mcp)
- [OpenAI Codex MCP Config](https://developers.openai.com/codex/mcp)
- [Cursor MCP Docs](https://docs.cursor.com/context/model-context-protocol)
- [Windsurf MCP Docs](https://docs.windsurf.com/windsurf/cascade/mcp)
- [VS Code MCP Docs](https://code.visualstudio.com/docs/copilot/chat/mcp-servers)
- [Zed MCP Docs](https://zed.dev/docs/ai/mcp)
- [Why MCP Deprecated SSE for Streamable HTTP](https://blog.fka.dev/blog/2025-06-06-why-mcp-deprecated-sse-and-go-with-streamable-http/)
- [Streamable HTTP Starter — TypeScript](https://github.com/ferrants/mcp-streamable-http-typescript-server)
- [SDK class verified from installed types](packages/mcp-server/node_modules/.pnpm/@modelcontextprotocol+sdk@1.29.0.../server/streamableHttp.d.ts)
