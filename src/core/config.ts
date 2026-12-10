import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';

// ============================================================================
// Configuration Schema
// ============================================================================

export const ModelPreferencesSchema = z.object({
  local_first: z.boolean().default(true),
  max_cost_per_call: z.number().positive().default(0.05),
  max_latency_ms: z.number().positive().default(30000),
  quality_threshold: z.number().min(0).max(1).default(0.7),
});

export const CacheConfigSchema = z.object({
  enabled: z.boolean().default(true),
  ttl_days: z.number().positive().default(30),
  max_size_gb: z.number().positive().default(5),
  warm_on_startup: z.boolean().default(true),
  directory: z.string().default('~/.agentvision/cache'),
});

export const CostConfigSchema = z.object({
  track: z.boolean().default(true),
  budget_usd: z.number().positive().default(10.0),
  alert_threshold: z.number().min(0).max(1).default(0.8),
  currency: z.string().default('USD'),
  pricing_overrides: z.record(z.object({ input: z.number(), output: z.number() })).default({}),
});

export const ToolConfigSchema = z.object({
  default_prompt: z.string().optional(),
  max_tokens: z.number().positive().optional(),
  confidence_threshold: z.number().min(0).max(1).optional(),
  max_objects: z.number().positive().optional(),
  languages: z.array(z.string()).optional(),
  preserve_layout: z.boolean().optional(),
});

export const PluginsConfigSchema = z.object({
  enabled: z.boolean().default(true),
  directories: z.array(z.string()).default(['./plugins', '~/.agentvision/plugins']),
  auto_load: z.boolean().default(true),
});

export const PerformanceConfigSchema = z.object({
  max_image_size: z.number().positive().default(2048),
  tile_large_images: z.boolean().default(true),
  parallel_tools: z.number().positive().default(2),
  prefetch_models: z.array(z.string()).default([]),
});

export const PrivacyConfigSchema = z.object({
  local_only: z.boolean().default(false),
  no_cloud_fallback: z.boolean().default(false),
  data_retention_days: z.number().positive().default(7),
  anonymize_logs: z.boolean().default(true),
});

export const LoggingConfigSchema = z.object({
  level: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  file: z.string().nullable().default(null),
  console: z.boolean().default(true),
  structured: z.boolean().default(false),
});

export const ModelsConfigSchema = z.object({
  default: z.string().default('ollama:llava-next'),
  fallback_chain: z.array(z.string()).default([
    'ollama:llava-next',
    'ollama:qwen2-vl:7b',
    'llama-cpp:llava-v1.6',
    'onnx:florence-2',
    'openai:gpt-4o-mini',
    'anthropic:claude-3.5-sonnet',
  ]),
  preferences: ModelPreferencesSchema.default({}),
});

export const AgentVisionConfigSchema = z.object({
  models: ModelsConfigSchema.default({}),
  cache: CacheConfigSchema.default({}),
  cost: CostConfigSchema.default({}),
  tools: z.record(ToolConfigSchema).default({}),
  plugins: PluginsConfigSchema.default({}),
  performance: PerformanceConfigSchema.default({}),
  privacy: PrivacyConfigSchema.default({}),
  logging: LoggingConfigSchema.default({}),
});

export type AgentVisionConfig = z.infer<typeof AgentVisionConfigSchema>;
export type ModelPreferences = z.infer<typeof ModelPreferencesSchema>;
export type CacheConfig = z.infer<typeof CacheConfigSchema>;
export type CostConfig = z.infer<typeof CostConfigSchema>;
export type ToolConfig = z.infer<typeof ToolConfigSchema>;
export type PluginsConfig = z.infer<typeof PluginsConfigSchema>;
export type PerformanceConfig = z.infer<typeof PerformanceConfigSchema>;
export type PrivacyConfig = z.infer<typeof PrivacyConfigSchema>;
export type LoggingConfig = z.infer<typeof LoggingConfigSchema>;
export type ModelsConfig = z.infer<typeof ModelsConfigSchema>;

// ============================================================================
// Configuration Manager
// ============================================================================

let configCache: AgentVisionConfig | null = null;
let configPath: string | null = null;

export function findConfigFile(): string | null {
  const searchPaths = [
    process.cwd(),
    path.join(process.cwd(), 'agentvision.yaml'),
    path.join(process.cwd(), 'agentvision.yml'),
    path.join(process.env.HOME || '', '.agentvision', 'config.yaml'),
    path.join(process.env.HOME || '', '.agentvision', 'config.yml'),
    path.join(process.env.APPDATA || '', 'agentvision', 'config.yaml'),
  ];

  for (const p of searchPaths) {
    if (fs.existsSync(p)) {
      const stat = fs.statSync(p);
      if (stat.isFile()) return p;
      const yamlPath = path.join(p, 'agentvision.yaml');
      const ymlPath = path.join(p, 'agentvision.yml');
      if (fs.existsSync(yamlPath)) return yamlPath;
      if (fs.existsSync(ymlPath)) return ymlPath;
    }
  }
  return null;
}

export function loadConfig(configFile?: string): AgentVisionConfig {
  if (configCache && !configFile) return configCache;

  const filePath = configFile || findConfigFile();
  configPath = filePath;

  let rawConfig: unknown = {};

  if (filePath && fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf-8');
    rawConfig = yaml.parse(content);
  }

  // Merge with environment variables
  const envConfig = loadFromEnv();
  const merged = deepMerge(rawConfig, envConfig);

  const result = AgentVisionConfigSchema.parse(merged);
  configCache = result;
  return result;
}

function loadFromEnv(): Partial<AgentVisionConfig> {
  const config: Partial<AgentVisionConfig> = {};

  // Privacy
  if (process.env.VISION_LOCAL_ONLY || process.env.VISION_NO_CLOUD_FALLBACK || process.env.VISION_DATA_RETENTION_DAYS) {
    config.privacy = {
      local_only: process.env.VISION_LOCAL_ONLY === 'true',
      no_cloud_fallback: process.env.VISION_NO_CLOUD_FALLBACK === 'true',
      data_retention_days: process.env.VISION_DATA_RETENTION_DAYS ? parseInt(process.env.VISION_DATA_RETENTION_DAYS) : 7,
      anonymize_logs: true,
    };
  }

  // Cache
  if (process.env.VISION_CACHE_DIR || process.env.VISION_CACHE_TTL_DAYS || process.env.VISION_CACHE_MAX_SIZE_GB) {
    config.cache = {
      enabled: true,
      directory: process.env.VISION_CACHE_DIR || '~/.agentvision/cache',
      ttl_days: process.env.VISION_CACHE_TTL_DAYS ? parseInt(process.env.VISION_CACHE_TTL_DAYS) : 30,
      max_size_gb: process.env.VISION_CACHE_MAX_SIZE_GB ? parseFloat(process.env.VISION_CACHE_MAX_SIZE_GB) : 5,
      warm_on_startup: true,
    };
  }

  // Cost
  if (process.env.VISION_COST_BUDGET_USD || process.env.VISION_COST_ALERT_THRESHOLD) {
    config.cost = {
      track: true,
      budget_usd: process.env.VISION_COST_BUDGET_USD ? parseFloat(process.env.VISION_COST_BUDGET_USD) : 10.0,
      alert_threshold: process.env.VISION_COST_ALERT_THRESHOLD ? parseFloat(process.env.VISION_COST_ALERT_THRESHOLD) : 0.8,
      currency: 'USD',
      pricing_overrides: {},
    };
  }

  // Performance
  if (process.env.VISION_MAX_IMAGE_SIZE || process.env.VISION_PARALLEL_TOOLS || process.env.VISION_TILE_LARGE_IMAGES) {
    config.performance = {
      max_image_size: process.env.VISION_MAX_IMAGE_SIZE ? parseInt(process.env.VISION_MAX_IMAGE_SIZE) : 2048,
      tile_large_images: process.env.VISION_TILE_LARGE_IMAGES === 'true',
      parallel_tools: process.env.VISION_PARALLEL_TOOLS ? parseInt(process.env.VISION_PARALLEL_TOOLS) : 2,
      prefetch_models: [],
    };
  }

  // Logging
  if (process.env.VISION_LOG_LEVEL) {
    config.logging = {
      level: process.env.VISION_LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error',
      file: null,
      console: true,
      structured: false,
    };
  }

  // Models
  if (process.env.OLLAMA_HOST || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.GOOGLE_API_KEY) {
    config.models = {
      default: 'ollama:llava-next',
      fallback_chain: [
        'ollama:llava-next',
        'ollama:qwen2-vl:7b',
        'llama-cpp:llava-v1.6',
        'onnx:florence-2',
        'openai:gpt-4o-mini',
        'anthropic:claude-3.5-sonnet',
      ],
      preferences: {
        local_first: true,
        max_cost_per_call: 0.05,
        max_latency_ms: 30000,
        quality_threshold: 0.7,
      },
    };
  }

  return config;
}

function deepMerge(target: any, source: any): any {
  if (!target) return source;
  if (!source) return target;

  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      result[key] = deepMerge(target[key], source[key]);
    } else if (source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

export function getConfig(): AgentVisionConfig {
  if (!configCache) return loadConfig();
  return configCache;
}

export function resetConfig(): void {
  configCache = null;
  configPath = null;
}

export function getConfigPath(): string | null {
  return configPath;
}