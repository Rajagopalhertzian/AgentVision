// ============================================================================
// MCP Server Core
// ============================================================================

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
  InitializeRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import pino from 'pino';

import { getConfig, loadConfig } from './config.js';
import { ToolRegistry } from './registry.js';
import { CacheManager } from '../cache/cache.js';
import { CostTracker } from '../cost/tracker.js';
import { ModelRouter } from '../models/router.js';
import { PluginManager } from '../plugins/loader.js';

const logger = pino({ name: 'agentvision:server' });

export class AgentVisionServer {
  private server: Server;
  private toolRegistry: ToolRegistry;
  private cache: CacheManager;
  private costTracker: CostTracker;
  private modelRouter: ModelRouter;
  private pluginManager: PluginManager;
  private initialized = false;

  constructor() {
    // Load configuration first
    loadConfig();

    // Initialize core services
    this.cache = new CacheManager();
    this.costTracker = new CostTracker();
    this.modelRouter = new ModelRouter();
    this.pluginManager = new PluginManager();
    this.toolRegistry = new ToolRegistry(this.modelRouter, this.cache, this.costTracker);

    // Create MCP server
    this.server = new Server(
      {
        name: 'agentvision',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
          resources: {},
          prompts: {},
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // Initialize handler
    this.server.setRequestHandler(InitializeRequestSchema, async (request) => {
      logger.info({ client: request.params.clientInfo }, 'Client initializing');
      return {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {},
          resources: {},
          prompts: {},
        },
        serverInfo: {
          name: 'agentvision',
          version: '0.1.0',
        },
      };
    });

    // List tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const tools = this.toolRegistry.getAllTools();
      return {
        tools: tools.map((tool) => ({
          name: tool.definition.name,
          description: tool.definition.description,
          inputSchema: tool.definition.inputSchema,
        })),
      };
    });

    // Call tool
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      const startTime = Date.now();

      logger.debug({ tool: name }, 'Tool called');

      try {
        const tool = this.toolRegistry.getTool(name);
        if (!tool) {
          throw new Error(`Tool not found: ${name}`);
        }

        const result = await tool.execute(args, {
          sessionId: 'default', // TODO: extract from context
          config: getConfig(),
          cache: this.cache,
          costTracker: this.costTracker,
          modelRouter: this.modelRouter,
        });

        const latency = Date.now() - startTime;
        logger.debug({ tool: name, latency }, 'Tool completed');

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        const latency = Date.now() - startTime;
        logger.error({ tool: name, latency, error }, 'Tool failed');
        throw error;
      }
    });

    // List resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      return {
        resources: [
          {
            uri: 'vision://cache/stats',
            name: 'Cache Statistics',
            description: 'Current cache statistics and hit rates',
            mimeType: 'application/json',
          },
          {
            uri: 'vision://models',
            name: 'Available Models',
            description: 'List of available vision models and their capabilities',
            mimeType: 'application/json',
          },
          {
            uri: 'vision://cost/summary',
            name: 'Cost Summary',
            description: 'Current session cost tracking summary',
            mimeType: 'application/json',
          },
        ],
      };
    });

    // Read resource
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const { uri } = request.params;

      if (uri === 'vision://cache/stats') {
        const stats = this.cache.getStats();
        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(stats, null, 2),
            },
          ],
        };
      }

      if (uri === 'vision://models') {
        const models = this.modelRouter.getAvailableModels();
        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(models, null, 2),
            },
          ],
        };
      }

      if (uri === 'vision://cost/summary') {
        const summary = this.costTracker.getSummary();
        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(summary, null, 2),
            },
          ],
        };
      }

      // Cache entries
      if (uri.startsWith('vision://cache/')) {
        const hash = uri.replace('vision://cache/', '');
        const entry = this.cache.get(hash);
        if (!entry) {
          throw new Error(`Cache entry not found: ${hash}`);
        }
        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(entry, null, 2),
            },
          ],
        };
      }

      // Model info
      if (uri.startsWith('vision://model/')) {
        const parts = uri.replace('vision://model/', '').split('/');
        const name = parts[0];
        const sub = parts[1];

        if (!name) throw new Error(`Invalid model URI: ${uri}`);

        if (sub === 'info') {
          const info = this.modelRouter.getModelInfo(name);
          if (!info) throw new Error(`Model not found: ${name}`);
          return {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(info, null, 2) }],
          };
        }

        if (sub === 'benchmark') {
          const benchmark = await this.modelRouter.getBenchmark(name);
          return {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(benchmark, null, 2) }],
          };
        }
      }

      throw new Error(`Resource not found: ${uri}`);
    });

    // List prompts
    this.server.setRequestHandler(ListPromptsRequestSchema, async () => {
      return {
        prompts: [
          {
            name: 'vision-analyze',
            description: 'Analyze an image with a custom prompt',
            arguments: [
              { name: 'image', description: 'Image path or URL', required: true },
              { name: 'prompt', description: 'Analysis prompt', required: false },
            ],
          },
          {
            name: 'vision-extract',
            description: 'Extract structured information from an image',
            arguments: [
              { name: 'image', description: 'Image path or URL', required: true },
              { name: 'schema', description: 'JSON schema for extraction', required: true },
            ],
          },
          {
            name: 'vision-compare',
            description: 'Compare two images for differences',
            arguments: [
              { name: 'image_a', description: 'First image', required: true },
              { name: 'image_b', description: 'Second image', required: true },
            ],
          },
        ],
      };
    });

    // Get prompt
    this.server.setRequestHandler(GetPromptRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      switch (name) {
        case 'vision-analyze':
          return {
            description: 'Analyze an image with a custom prompt',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Analyze this image: ${args?.prompt || 'Describe in detail.'}`,
                },
              },
            ],
          };

        case 'vision-extract':
          return {
            description: 'Extract structured information from an image',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Extract information from this image according to this schema: ${args?.schema}`,
                },
              },
            ],
          };

        case 'vision-compare':
          return {
            description: 'Compare two images for differences',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: 'Compare these two images and describe the differences.',
                },
              },
            ],
          };

        default:
          throw new Error(`Prompt not found: ${name}`);
      }
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    logger.info('Initializing AgentVision server...');

    // Initialize core services
    await this.cache.initialize();
    await this.costTracker.initialize();
    await this.modelRouter.initialize();
    await this.pluginManager.initialize();
    await this.toolRegistry.initialize();

    this.initialized = true;
    logger.info('AgentVision server initialized');
  }

  async start(): Promise<void> {
    await this.initialize();

    const transport = new StdioServerTransport();
    await this.server.connect(transport);

    logger.info('AgentVision server started');
  }

  async stop(): Promise<void> {
    logger.info('Stopping AgentVision server...');

    await this.pluginManager.shutdown();
    await this.cache.shutdown();
    await this.costTracker.shutdown();

    logger.info('AgentVision server stopped');
  }
}

// ============================================================================
// Main Entry Point
// ============================================================================

async function main(): Promise<void> {
  const server = new AgentVisionServer();

  // Handle shutdown signals
  process.on('SIGINT', async () => {
    await server.stop();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    await server.stop();
    process.exit(0);
  });

  try {
    await server.start();
  } catch (error) {
    logger.error({ error }, 'Server failed to start');
    process.exit(1);
  }
}

main();