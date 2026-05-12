#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { saveContext } from './storage.js';
import { registerResources } from './resources.js';
import type { CapturedContext } from '@capture-context/types';

const server = new Server(
  { name: 'capture-context-mcp', version: '0.1.0' },
  { capabilities: { resources: {} } },
);

registerResources(server);

// HTTP endpoint for extension push (OUD-66) is wired here via a sidecar HTTP
// server — full implementation deferred to OUD-66.
export { saveContext };
export type { CapturedContext };

const transport = new StdioServerTransport();
await server.connect(transport);
