// ============================================================================
// Post-install Script
// ============================================================================

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

console.log('🔧 AgentVision post-install setup...');

// Create config directory
const configDir = path.join(os.homedir(), '.agentvision');
const cacheDir = path.join(configDir, 'cache');
const pluginsDir = path.join(configDir, 'plugins');
const onnxDir = path.join(configDir, 'onnx_models');

for (const dir of [configDir, cacheDir, pluginsDir, onnxDir]) {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        console.log(`  Created: ${dir}`);
    }
}

// Create default config if not exists
const configPath = path.join(configDir, 'config.yaml');
if (!fs.existsSync(configPath)) {
    const defaultConfig = `# AgentVision Configuration
# See https://github.com/agentvision/agentvision for full documentation

models:
  default: "ollama:llava-next"
  fallback_chain:
    - "ollama:llava-next"
    - "ollama:qwen2-vl:7b"
    - "llama-cpp:llava-v1.6"
    - "onnx:florence-2"
    - "openai:gpt-4o-mini"
    - "anthropic:claude-3.5-sonnet"
  preferences:
    local_first: true
    max_cost_per_call: 0.05
    max_latency_ms: 30000
    quality_threshold: 0.7

cache:
  enabled: true
  ttl_days: 30
  max_size_gb: 5
  warm_on_startup: true
  directory: "~/.agentvision/cache"

cost:
  track: true
  budget_usd: 10.00
  alert_threshold: 0.8
  currency: USD

tools:
  analyze_image:
    default_prompt: "Describe this image in detail."
    max_tokens: 1000
  detect_objects:
    confidence_threshold: 0.5
    max_objects: 50
  extract_text:
    languages: ["en"]
    preserve_layout: true

plugins:
  enabled: true
  directories:
    - "./plugins"
    - "~/.agentvision/plugins"
  auto_load: true

performance:
  max_image_size: 2048
  tile_large_images: true
  parallel_tools: 2
  prefetch_models: []

privacy:
  local_only: false
  no_cloud_fallback: false
  data_retention_days: 7
  anonymize_logs: true

logging:
  level: "info"
  file: null
  console: true
  structured: false
`;
    fs.writeFileSync(configPath, defaultConfig);
    console.log(`  Created default config: ${configPath}`);
}

console.log('✅ Post-install setup complete!');
console.log('');
console.log('Next steps:');
console.log('  1. Configure your model providers (Ollama, OpenAI, Anthropic, Google)');
console.log('  2. For local models: ollama pull llava-next');
console.log('  3. Run: agentvision');
console.log('  4. Add to your MCP client config');