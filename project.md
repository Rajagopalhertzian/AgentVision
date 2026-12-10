# AgentVision - MCP Vision Tool for AI Agents

## Project Goal

Build a **cross-platform, agent-native MCP server** for vision capabilities that fills the critical gaps in existing MCP vision tools. Target: List on mcpmarket.com as the go-to vision MCP for AI agents.

---

## Market Analysis: Existing MCP Vision Tools

### Current Landscape (as of Dec 2026)

| Tool | Tools | Platform | Local/Offline | Key Limitation |
|------|-------|----------|---------------|----------------|
| **vision-mcp-server** (calandnong) | 7 specialized | Cross-platform | ❌ Cloud only (OpenAI) | No local models, no batch, no caching |
| **Vision-MCP** (i-richardwang) | 1 generic | Cross-platform | ❌ Cloud only | Single tool, no structure |
| **vision-mcp-server** (ModelScope) | 1 generic | Cross-platform | ❌ Cloud only | Single tool, ModelScope only |
| **macos-vision-mcp** (woladi) | 10 specialized | **macOS only** | ✅ **Apple Vision** | Not cross-platform |
| **vision-mcp** (Jian-1197) | 1 generic | Cross-platform | ⚠️ Ollama support | Rated 2/5 completeness, no structure |

---

## Critical Gaps Identified

### 1. **No Cross-Platform Local/Offline Vision**
- Only macOS has native offline (Apple Vision Framework)
- Windows/Linux users forced to use cloud APIs → privacy, cost, latency issues
- Ollama/llama.cpp/ONNX support exists but not integrated into MCP vision servers

### 2. **Tools Are Too Generic or Too Narrow**
- Most offer single `analyze_image` tool → agents can't compose workflows
- Even 7-tool server lacks: object detection, segmentation, video, batch, streaming
- No structured JSON outputs → agents can't reliably parse results

### 3. **No Agent-Native Design**
- No tool composition/chaining (detect → crop → analyze each → summarize)
- No state management across tool calls
- No conversation context awareness
- No progressive/streaming results for long-running analysis

### 4. **No Smart Model Routing**
- Manual provider selection only
- No auto-fallback (local → cloud → another provider)
- No cost/latency/quality optimization
- No benchmarking on user's data

### 5. **No Caching or Cost Control**
- Re-analyzing same images costs tokens every time
- No token usage tracking, budgets, or cost reporting
- No content-addressable cache with TTL

### 6. **No Video/Temporal Support**
- Explicitly removed in forks
- No keyframe extraction, no temporal analysis

### 7. **No Extensibility**
- Can't add custom models or tools
- No plugin system for domain-specific vision tasks

---

## Our Solution: AgentVision

### Vision Statement
**"The vision layer for AI agents — cross-platform, local-first, composable, and cost-aware."**

### Core Differentiators

| Feature | AgentVision | Existing Tools |
|---------|-------------|----------------|
| **Cross-platform local inference** | ✅ Ollama, llama.cpp, ONNX, Transformers.js | ❌ macOS only |
| **Structured tool outputs (JSON Schema)** | ✅ All tools | ❌ Plain text |
| **Tool composition/chaining** | ✅ Pipeline API | ❌ Not supported |
| **Smart model router** | ✅ Auto-select + fallback | ❌ Manual only |
| **Content-addressable cache** | ✅ With TTL, warming | ❌ None |
| **Cost/token tracking** | ✅ Per-tool, budgets, alerts | ❌ None |
| **Batch + streaming** | ✅ Native support | ❌ Single-shot only |
| **Video keyframe analysis** | ✅ Planned | ❌ Removed |
| **Plugin/extension system** | ✅ Custom models & tools | ❌ None |
| **Privacy modes** | ✅ Local-only, no-cloud, retention | ❌ Cloud-only |

---

## Phase 1: MVP (8-10 weeks)

### Core Tools (12 specialized tools)

| Tool | Purpose | Output Schema |
|------|---------|---------------|
| `analyze_image` | General VQA with structured JSON | `ImageAnalysis` |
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

### Infrastructure

- **Model Router**: Auto-select (local Ollama → local llama.cpp → cloud fallback)
- **Cache Layer**: SQLite + content-addressable, TTL, cache warming
- **Cost Tracker**: SQLite, per-session/project, budget alerts
- **Plugin SDK**: TypeScript/Python for custom tools/models
- **Config**: YAML + env vars, hot-reload

### Supported Models (Phase 1)

| Category | Models |
|----------|--------|
| **Local (Ollama)** | llava, llava-next, bakllava, moondream, minicpm-v, qwen2-vl |
| **Local (llama.cpp)** | llava-v1.5, llava-v1.6, moondream |
| **Local (ONNX)** | CLIP, BLIP, Florence-2, Phi-3.5-vision |
| **Cloud (fallback)** | GPT-4o, Claude 3.5 Sonnet, Gemini 1.5 Pro |

---

## Phase 2: Agent-Native Features (4-6 weeks)

- **Pipeline API**: `vision.pipeline([detect_objects, extract_text, summarize])`
- **State Management**: Conversation-scoped image references, tool result chaining
- **Streaming Results**: Progressive JSON for long analyses
- **Benchmark Harness**: Compare models on user's images
- **MCP Resource Support**: `vision://cache/{hash}`, `vision://model/{name}/info`

---

## Phase 3: Market Polish (2-3 weeks)

- **mcpmarket.com listing** with benchmarks, demos, comparison table
- **Documentation**: Quickstart, agent patterns, plugin guide
- **CI/CD**: Multi-platform releases, automated testing
- **Community**: Discord, GitHub Discussions, contribution guide

---

## Technical Architecture

```
agentvision/
├── src/
│   ├── core/           # MCP server, tool registry, config
│   ├── tools/          # 12 vision tools (each independent)
│   ├── models/         # Model router, providers (Ollama, llama.cpp, ONNX, cloud)
│   ├── cache/          # Content-addressable cache + TTL
│   ├── cost/           # Token tracking, budgets, reporting
│   ├── pipeline/       # Tool composition, streaming
│   ├── plugins/        # Plugin SDK, loader
│   └── index.ts        # MCP entry point
├── tests/              # Vitest + integration tests
├── benchmarks/         # Model comparison harness
├── docs/               # Documentation site
├── examples/           # Agent workflows, plugin examples
└── package.json
```

### Key Dependencies

- **Runtime**: Node.js 20+ (TypeScript)
- **MCP**: @modelcontextprotocol/sdk
- **Local Inference**: ollama-js, node-llama-cpp, onnxruntime-node
- **Image Processing**: sharp, @img/sharp
- **Cache/DB**: better-sqlite3
- **Config**: yaml, zod
- **Testing**: vitest, @modelcontextprotocol/inspector

---

## Success Metrics for mcpmarket.com

1. **Completeness**: 12 tools covering 95% of agent vision needs (vs 2/5 for competitors)
2. **Local-first**: Works fully offline on Windows/Linux/macOS
3. **Agent-native**: Structured outputs, pipelines, state management
4. **Cost-aware**: Built-in tracking, budgets, local model preference
5. **Extensible**: Plugin system for custom domains
6. **Benchmark-driven**: Published comparisons on real tasks

---

## Competitive Positioning

| Dimension | AgentVision | Best Competitor |
|-----------|-------------|-----------------|
| **Platform support** | Win/Linux/macOS | macOS only (local) |
| **Tool count** | 12 specialized | 7 specialized |
| **Output structure** | Full JSON Schema | Plain text |
| **Local models** | 3 runtimes + 15+ models | 1 runtime (Ollama) |
| **Agent features** | Pipelines, state, streaming | None |
| **Cost control** | Budgets, tracking, local-first | None |
| **Extensibility** | Plugin SDK | None |
| **Video** | Keyframe + temporal | Removed |

---

## Go-to-Market

1. **Launch on mcpmarket.com** with "Local-First Vision for Agents" tagline
2. **Benchmark blog post**: "Why existing MCP vision tools fail agents"
3. **Agent workflow demos**: Code review, UI testing, document processing, data analysis
4. **Plugin showcase**: Custom tools for medical imaging, industrial inspection, etc.
5. **Community building**: Discord, weekly office hours, plugin contests

---

## Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Local model quality insufficient | Medium | High | Cloud fallback, benchmark-driven model selection |
| ONNX/llama.cpp integration complex | High | Medium | Start with Ollama, add others incrementally |
| MCP spec changes | Low | High | Follow spec closely, abstraction layer |
| Performance (large images) | Medium | Medium | Tiling, progressive loading, caching |
| Maintenance burden (many models) | Medium | Medium | Plugin system, community contributions |

---

## Next Steps

1. ✅ Market analysis complete
2. 📋 Create detailed spec (SPEC.md)
3. 🏗️ Initialize repo with TypeScript, MCP SDK, tool scaffolding
4. 🔧 Implement core: config, model router, cache, cost tracker
5. 🛠️ Implement 12 tools (2/week)
6. 🧪 Integration tests + benchmarks
7. 📦 Package, publish to npm, submit to mcpmarket.com
8. 📝 Documentation, demos, plugin examples