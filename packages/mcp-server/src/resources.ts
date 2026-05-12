import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { getContext, listContexts } from './storage.js';

const SAFE_ID_RE = /^[a-zA-Z0-9._-]+$/;

/**
 * @param server - MCP server instance to attach resource handlers to
 */
export function registerResources(server: Server): void {
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const contexts = await listContexts();
    return {
      resources: contexts.map((ctx) => ({
        uri: `capture-context://${ctx.id}`,
        name: `Context from ${ctx.source} — ${ctx.capturedAt}`,
        description: `${ctx.totalMessages} messages captured via ${ctx.method}`,
        mimeType: 'text/markdown',
      })),
    };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params;

    let id: string;
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== 'capture-context:') {
        throw new Error(`Unsupported resource URI: ${uri}`);
      }
      id = parsed.hostname;
    } catch {
      throw new Error(`Invalid resource URI: ${uri}`);
    }

    if (!SAFE_ID_RE.test(id)) {
      throw new Error(`Invalid context id: ${id}`);
    }

    const context = await getContext(id);
    if (!context) {
      throw new Error(`Context not found: ${id}`);
    }

    return {
      contents: [
        {
          uri,
          mimeType: 'text/markdown',
          text: context.markdown,
        },
      ],
    };
  });
}
