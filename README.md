# Capture Context

> Never lose your LLM reasoning chain again.

Capture Context is an open-source Chrome extension + MCP server that lets you snapshot a running LLM conversation and carry it into a new session — or pull it directly into developer tools like Claude Code.

## How it works

1. You're deep in a conversation on Claude.ai, ChatGPT, or Gemini and your context window is filling up
2. Click the **Capture Context** extension button
3. The extension scrapes the conversation, compresses it with Gemini Nano (on-device, free) or a rule-based fallback, and formats it as structured markdown
4. The markdown is auto-copied to clipboard — paste it into a fresh session and pick up exactly where you left off
5. If the MCP server is running, Claude Code can also pull the context directly via `capture-context://`

## Architecture

```text
Browser (Extension)  →  Extraction Engine  →  Clipboard / MCP Server  →  Claude Code
Claude.ai / ChatGPT      Gemini Nano (on-device)    Structured markdown     fetch context
Gemini                   Rule-based fallback
```

## Packages

| Package | Description |
|---------|-------------|
| `packages/extension` | Chrome Manifest V3 extension (Vite + @crxjs) |
| `packages/mcp-server` | Local MCP server exposing captured contexts as resources |
| `shared/types` | Shared TypeScript types across all packages |

## Setup

**Prerequisites:** Node 20+, pnpm 9+

```bash
git clone https://github.com/OudenX/capture-context.git
cd capture-context
pnpm install
```

## Development

```bash
# Build all packages
pnpm build

# Watch mode for extension
cd packages/extension && pnpm dev

# Run MCP server in dev mode
cd packages/mcp-server && pnpm dev

# Run all tests
pnpm test

# Lint
pnpm lint

# Type check
pnpm typecheck
```

## Loading the extension in Chrome

1. Run `pnpm build` in `packages/extension`
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select `packages/extension/dist`

## MCP Server setup (for Claude Code)

```bash
# Install globally
npm install -g @capture-context/mcp-server

# Or run directly
npx capture-context-mcp
```

Add to your Claude Code MCP config:

```json
{
  "mcpServers": {
    "capture-context": {
      "command": "npx",
      "args": ["capture-context-mcp"]
    }
  }
}
```

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

MIT — see [LICENSE](./LICENSE).
