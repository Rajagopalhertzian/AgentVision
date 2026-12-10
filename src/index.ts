// ============================================================================
// AgentVision - Main Entry Point
// ============================================================================

import { AgentVisionServer } from './core/server.js';
import { loadConfig } from './core/config.js';
import pino from 'pino';

// Configure logger
const logger = pino({
  level: process.env.VISION_LOG_LEVEL || 'info',
  transport: process.env.NODE_ENV !== 'production' ? {
    target: 'pino-pretty',
    options: { colorize: true, translateTime: 'HH:MM:ss Z' }
  } : undefined,
});

// Load configuration early
loadConfig();

async function main(): Promise<void> {
  logger.info('Starting AgentVision MCP Server v0.1.0');

  const server = new AgentVisionServer();

  // Handle graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutdown signal received');
    try {
      await server.stop();
      logger.info('Server stopped gracefully');
      process.exit(0);
    } catch (error) {
      logger.error({ error }, 'Error during shutdown');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // Handle uncaught errors
  process.on('uncaughtException', (error) => {
    logger.fatal({ error }, 'Uncaught exception');
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.fatal({ reason }, 'Unhandled rejection');
    process.exit(1);
  });

  try {
    await server.start();
    logger.info('AgentVision server running');
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

main();