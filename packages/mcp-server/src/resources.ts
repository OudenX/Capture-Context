import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { getContext, listContexts } from './storage.js';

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
    const id = uri.replace('capture-context://', '');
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
