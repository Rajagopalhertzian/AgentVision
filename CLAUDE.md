# AgentVision - MCP Vision Tool for AI Agents

## Project Overview

**AgentVision** is a cross-platform, agent-native MCP server providing vision capabilities for AI agents. It fills critical gaps in existing MCP vision tools: no cross-platform local inference, generic single-tool designs, no agent-native composition, no cost tracking, and no extensibility.

**Target**: List on mcpmarket.com as the go-to vision MCP for AI agents.

**Vision**: *"The vision layer for AI agents — cross-platform, local-first, composable, and cost-aware."*

---

## Market Analysis Summary

### Existing Tools & Their Gaps

| Tool | Tools | Platform | Local | Key Gap |
|------|-------|----------|-------|---------|
| calandnong/vision-mcp-server | 7 | Cross-platform | ❌ | Cloud-only, no batch/cache |
| i-richardwang/Vision-MCP | 1 | Cross-platform | ❌ | Single generic tool |
| ModelScope vision-mcp | 1 | Cross-platform | ❌ | Single tool, one provider |
| woladi/macos-vision-mcp | 10 | **macOS only** | ✅ Apple Vision | Not cross-platform |
| Jian-1197/vision-mcp | 1 | Cross-platform | ⚠️ Ollama | Rated 2/5 completeness |

### Critical Gaps We Fill

1. **No cross-platform local/offline** — Only macOS has native offline; Windows/Linux forced to cloud
2. **Tools too generic/narrow** — Most have single `analyze_image`; no structured outputs for agent composition
3. **Not agent-native** — No tool chaining, state management, streaming, or conversation context
4. **No smart model routing** — Manual provider selection, no fallback, no cost/quality optimization
5. **No caching/cost control** — Re-analysis costs tokens every time; no budgets or tracking
6. **No video support** — Explicitly removed in forks
7. **No extensibility** — Can't add custom models or domain-specific tools

---

## Architecture

### Tech Stack

- **Runtime**: Node.js 20+ with TypeScript
- **MCP SDK**: `@modelcontextprotocol/sdk`
- **Local Inference**: 
  - Ollama via `ollama-js`
  - llama.cpp via `node-llama-cpp`
  - ONNX Runtime via `onnxruntime-node`
  - Transformers.js for browser-compatible models
- **Image Processing**: `sharp` for preprocessing, tiling, format conversion
- **Cache/Storage**: `better-sqlite3` (content-addressable + TTL)
- **Config**: `yaml` + `zod` validation, hot-reload
- **Testing**: `vitest` + `@modelcontextprotocol/inspector`

### Project Structure

```
agentvision/
├── src/
│   ├── core/           # MCP server, tool registry, config manager
│   │   ├── server.ts
│   │   ├── registry.ts
│   │   └── config.ts
│   ├── tools/          # 12 specialized vision tools
│   │   ├── analyze_image.ts
│   │   ├── describe_image.ts
│   │   ├── detect_objects.ts
│   │   ├── segment_image.ts
│   │   ├── extract_text.ts
│   │   ├── analyze_document.ts
│   │   ├── analyze_chart.ts
│   │   ├── analyze_diagram.ts
│   │   ├── analyze_ui.ts
│   │   ├── compare_images.ts
│   │   ├── extract_keyframes.ts
│   │   └── analyze_video.ts
│   ├── models/         # Model router & providers
│   │   ├── router.ts
│   │   ├── providers/
│   │   │   ├── ollama.ts
│   │   │   ├── llama-cpp.ts
│   │   │   ├── onnx.ts
│   │   │   ├── openai.ts
│   │   │   ├── anthropic.ts
│   │   │   └── google.ts
│   │   └── registry.ts
│   ├── cache/          # Content-addressable cache
│   │   ├── cache.ts
│   │   └── schema.ts
│   ├── cost/           # Token tracking & budgets
│   │   ├── tracker.ts
│   │   └── schema.ts
│   ├── pipeline/       # Tool composition & streaming
│   │   ├── pipeline.ts
│   │   └── state.ts
│   ├── plugins/        # Plugin SDK
│   │   ├── sdk.ts
│   │   └── loader.ts
│   ├── types/          # Shared TypeScript types & JSON Schemas
│   │   ├── tools.ts
│   │   ├── models.ts
│   │   └── cache.ts
│   └── index.ts        # MCP entry point
├── tests/
│   ├── unit/
│   ├── integration/
│   └── fixtures/
├── benchmarks/
│   ├── harness.ts
│   └── datasets/
├── docs/
├── examples/
│   ├── agent-workflows/
│   └── plugins/
├── package.json
├── tsconfig.json
├── SPEC.md
└── CLAUDE.md
```

---

## Phase 1: MVP (8-10 weeks)

### 12 Core Tools with Structured JSON Outputs

| Tool | Description | Output Schema |
|------|-------------|---------------|
| `analyze_image` | General VQA with custom prompts | `ImageAnalysis` |
| `describe_image` | Detailed captioning | `ImageDescription` |
| `detect_objects` | Object detection + bounding boxes | `ObjectDetection[]` |
| `segment_image` | Instance/semantic segmentation | `SegmentationMask[]` |
| `extract_text` | OCR with layout preservation | `OCRResult` |
| `analyze_document` | Document understanding (tables, forms) | `DocumentAnalysis` |
| `analyze_chart` | Data visualization insights | `ChartAnalysis` |
| `analyze_diagram` | Architecture/flowchart/UML parsing | `DiagramAnalysis` |
| `analyze_ui` | Screenshot → component tree, accessibility | `UIAnalysis` |
| `compare_images` | Visual diff, change detection | `VisualDiff` |
| `extract_keyframes` | Video → keyframes + timestamps | `Keyframe[]` |
| `analyze_video` | Temporal analysis from keyframes | `VideoAnalysis` |

### Infrastructure Components

- **Model Router**: Auto-select (local Ollama → local llama.cpp → cloud fallback) based on task, cost, latency
- **Cache Layer**: SQLite content-addressable cache with TTL, cache warming, hit/miss metrics
- **Cost Tracker**: Per-tool, per-session, per-project token/cost tracking with budget alerts
- **Plugin SDK**: TypeScript/Python for custom tools/models
- **Config**: YAML + env vars with hot-reload

### Supported Models (Phase 1)

| Category | Models |
|----------|--------|
| **Local (Ollama)** | llava, llava-next, bakllava, moondream, minicpm-v, qwen2-vl, llama3.2-vision |
| **Local (llama.cpp)** | llava-v1.5, llava-v1.6, moondream, minicpm-v |
| **Local (ONNX)** | CLIP, BLIP, Florence-2, Phi-3.5-vision, MiniCPM-V |
| **Cloud (fallback)** | GPT-4o, GPT-4o-mini, Claude 3.5 Sonnet, Gemini 1.5 Pro/Flash |

---

## Phase 2: Agent-Native Features (4-6 weeks)

- **Pipeline API**: `vision.pipeline([detect_objects, extract_text, summarize])`
- **State Management**: Conversation-scoped image references, tool result chaining
- **Streaming Results**: Progressive JSON for long-running analyses
- **Benchmark Harness**: Compare models on user's own images
- **MCP Resources**: `vision://cache/{hash}`, `vision://model/{name}/info`

---

## Phase 3: Market Polish (2-3 weeks)

- mcpmarket.com listing with benchmarks, demos, comparison table
- Documentation: Quickstart, agent patterns, plugin guide
- CI/CD: Multi-platform releases, automated testing
- Community: Discord, GitHub Discussions, contribution guide

---

## Development Commands

```bash
# Install dependencies
npm install

# Development (with hot reload)
npm run dev

# Build
npm run build

# Run tests
npm test

# Run integration tests with MCP Inspector
npm run test:inspector

# Run benchmarks
npm run benchmark

# Lint & format
npm run lint
npm run format

# Type check
npm run typecheck

# Package for distribution
npm pack
```

---

## Configuration

### Environment Variables

```env
# Model providers (at least one required)
OLLAMA_HOST=http://localhost:11434
LLAMA_CPP_MODEL_PATH=/path/to/model.gguf
ONNX_MODEL_DIR=/path/to/onnx/models

# Cloud fallbacks (optional)
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-...
GOOGLE_API_KEY=...

# Cache & cost
VISION_CACHE_DIR=~/.agentvision/cache
VISION_CACHE_TTL_DAYS=30
VISION_COST_BUDGET_USD=10.00
VISION_COST_ALERT_THRESHOLD=0.8

# Performance
VISION_MAX_IMAGE_SIZE=2048
VISION_TILE_LARGE_IMAGES=true
VISION_PARALLEL_TOOLS=2

# Privacy
VISION_LOCAL_ONLY=false
VISION_NO_CLOUD_FALLBACK=false
VISION_DATA_RETENTION_DAYS=7
```

### Config File (`agentvision.yaml`)

```yaml
models:
  default: "ollama:llava-next"
  fallback_chain:
    - "ollama:llava-next"
    - "ollama:qwen2-vl"
    - "llama-cpp:llava-v1.6"
    - "openai:gpt-4o-mini"
    - "anthropic:claude-3.5-sonnet"
  
  preferences:
    local_first: true
    max_cost_per_call: 0.05
    max_latency_ms: 30000

cache:
  enabled: true
  ttl_days: 30
  max_size_gb: 5
  warm_on_startup: true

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
```

---

## Key Design Decisions

### 1. Structured Outputs (JSON Schema) for Every Tool
Enables reliable agent composition. Each tool returns typed JSON, not plain text.

### 2. Model Router with Fallback Chains
Automatic selection based on: task type, image size, cost budget, latency requirements, quality needs.

### 3. Content-Addressable Cache
SHA-256 of (image + prompt + model + params) → cached result. TTL + LRU eviction.

### 4. Local-First by Default
Prefers local models; cloud only as fallback. Configurable `local_only` mode for air-gapped environments.

### 5. Plugin System from Day One
Custom tools, custom model adapters, custom pre/post-processors. Community extensibility.

### 6. Agent-Native Pipeline API
Tools can be chained with structured data passing between them. State maintained across calls.

---

## Testing Strategy

- **Unit tests**: Each tool, provider, cache, cost tracker in isolation
- **Integration tests**: Full MCP server with Inspector, real models
- **Benchmark tests**: Compare models on labeled datasets (accuracy, latency, cost)
- **Agent workflow tests**: End-to-end agent scenarios (code review, UI testing, doc processing)

---

## Publishing to mcpmarket.com

### Required Assets
1. Server manifest (`package.json` with MCP metadata)
2. README with quickstart, tool reference, configuration
3. Benchmark results (local vs cloud, accuracy vs latency)
4. Demo videos/GIFs for each tool category
5. Comparison table vs competitors
6. Plugin examples

### Positioning Keywords
- `local-first`, `offline`, `cross-platform`, `agent-native`, `composable`, `cost-aware`, `extensible`

---

## References

- [MCP Specification](https://modelcontextprotocol.io/specification)
- [mcpmarket.com](https://mcpmarket.com)
- [Ollama Vision Models](https://ollama.com/search?c=vision)
- [llama.cpp LLaVA](https://github.com/ggml-org/llama.cpp/tree/master/examples/llava)
- [ONNX Runtime Vision](https://onnxruntime.ai/docs/tutorials/vision)
- [Transformers.js](https://huggingface.co/docs/transformers.js)

---

## Memory Links

- [[project-spec]] - Full project specification in SPEC.md
- [[market-analysis]] - Competitive analysis details
- [[architecture-decisions]] - Key architectural choices