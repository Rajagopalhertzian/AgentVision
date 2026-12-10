// ============================================================================
// Plugin Manager
// ============================================================================

import * as fs from 'fs';
import * as path from 'path';
import { getConfig } from '../core/config.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:plugins' });

export interface Plugin {
  name: string;
  version: string;
  description: string;
  tools: Map<string, any>;
  models: Map<string, any>;
  initialize(context: PluginContext): Promise<void>;
  shutdown(): Promise<void>;
}

export interface PluginContext {
  config: any;
  registerTool: (tool: any) => void;
  registerModel: (model: any) => void;
}

export interface PluginManifest {
  name: string;
  version: string;
  description: string;
  author: string;
  license: string;
  tools: Array<{
    name: string;
    description: string;
    input_schema: object;
    output_schema: object;
  }>;
  models: Array<{
    name: string;
    type: string;
    path: string;
    capabilities: string[];
  }>;
  hooks: {
    pre_process?: string;
    post_process?: string;
  };
}

export class PluginManager {
  private plugins = new Map<string, Plugin>();
  private pluginDirs: string[];
  private initialized = false;

  constructor() {
    this.pluginDirs = getConfig().plugins.directories.map((dir: string) => {
      if (dir.startsWith('~/')) return path.join(process.env.HOME || '', dir.slice(2));
      if (dir.startsWith('%APPDATA%/')) return path.join(process.env.APPDATA || '', dir.slice(10));
      return path.resolve(dir);
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    const config = getConfig();
    if (!config.plugins.enabled) {
      logger.info('Plugins disabled');
      this.initialized = true;
      return;
    }

    logger.info('Initializing plugin manager...');

    for (const dir of this.pluginDirs) {
      await this.loadPluginsFromDir(dir);
    }

    this.initialized = true;
    logger.info({ plugins: this.plugins.size }, 'Plugin manager initialized');
  }

  private async loadPluginsFromDir(dir: string): Promise<void> {
    if (!fs.existsSync(dir)) {
      logger.debug({ dir }, 'Plugin directory does not exist');
      return;
    }

    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const pluginPath = path.join(dir, entry.name);
      const manifestPath = path.join(pluginPath, 'plugin.json');

      if (!fs.existsSync(manifestPath)) continue;

      try {
        await this.loadPlugin(pluginPath);
      } catch (error) {
        logger.error({ plugin: entry.name, error }, 'Failed to load plugin');
      }
    }
  }

  private async loadPlugin(pluginPath: string): Promise<void> {
    const manifestPath = path.join(pluginPath, 'plugin.json');
    const manifestContent = fs.readFileSync(manifestPath, 'utf-8');
    const manifest: PluginManifest = JSON.parse(manifestContent);

    logger.debug({ plugin: manifest.name }, 'Loading plugin');

    // Load plugin entry point
    const entryPoint = path.join(pluginPath, 'index.js');
    if (!fs.existsSync(entryPoint)) {
      throw new Error(`Plugin entry point not found: ${entryPoint}`);
    }

    const pluginModule = await import(`file://${entryPoint}`);
    const plugin: Plugin = pluginModule.default || pluginModule;

    // Initialize plugin with context
    const context: PluginContext = {
      config: getConfig(),
      registerTool: (tool) => {
        // Tools will be registered via the tool registry
        logger.debug({ tool: tool.definition?.name }, 'Plugin tool registered');
      },
      registerModel: (model) => {
        logger.debug({ model: model.name }, 'Plugin model registered');
      },
    };

    await plugin.initialize(context);
    this.plugins.set(manifest.name, plugin);

    logger.info({ plugin: manifest.name, version: manifest.version }, 'Plugin loaded');
  }

  getPlugin(name: string): Plugin | undefined {
    return this.plugins.get(name);
  }

  getAllPlugins(): Plugin[] {
    return Array.from(this.plugins.values());
  }

  async shutdown(): Promise<void> {
    for (const [name, plugin] of this.plugins) {
      try {
        await plugin.shutdown();
        logger.debug({ plugin: name }, 'Plugin shut down');
      } catch (error) {
        logger.error({ plugin: name, error }, 'Plugin shutdown failed');
      }
    }
    this.plugins.clear();
  }
}