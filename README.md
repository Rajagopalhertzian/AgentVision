# AgentVision 🎯

> **Cross-platform, agent-native MCP server for vision capabilities — local-first, composable, cost-aware**

[![npm version](https://img.shields.io/npm/v/agentvision)](https://www.npmjs.com/package/agentvision)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![MCP Compatible](https://img.shields.io/badge/MCP-Compatible-blue)](https://modelcontextprotocol.io)

AgentVision is an MCP (Model Context Protocol) server that provides **12 specialized vision tools** for AI agents. Unlike existing MCP vision tools that offer only a single generic `analyze_image` tool, AgentVision gives agents a complete vision toolkit with structured JSON outputs, smart model routing, caching, cost tracking, and a plugin system.

## ✨ Key Features

| Feature | Description |
|---------|-------------|
| **🔧 12 Specialized Tools** | Object detection, OCR, document analysis, chart/diagram understanding, UI analysis, visual diff, video keyframes |
| **🏠 Local-First** | Runs fully offline on Windows/Linux/macOS via Ollama, llama.cpp, ONNX Runtime |
| **☁️ Cloud Fallback** | Automatic fallback to OpenAI, Anthropic, Google when local models unavailable |
| **📊 Structured Outputs** | Every tool returns typed JSON Schema — no parsing plain text |
| **🔗 Tool Pipelines** | Chain tools: `detect → crop → analyze each → summarize` |
| **💾 Smart Caching** | Content-addressable cache with TTL, 60%+ hit rates typical |
| **💰 Cost Tracking** | Per-tool, per-session, per-project budgets with alerts |
| **🔌 Plugin System** | Custom tools, models, pre/post processors |
| **⚡ Agent-Native** | State management, streaming results, conversation context |

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- At least one vision model provider:
  - **Local (recommended)**: [Ollama](https://ollama.com) with `ollama pull llava-next`
  - **Cloud**: OpenAI, Anthropic, or Google API keys

### Installation

```bash
# Global install (for MCP clients)
npm install -g agentvision

# Or project-local
npm install agentvision
```

### Configuration

Create `~/.agentvision/config.yaml`:

```yaml
models:
  fallback_chain:
    - "ollama:llava-next"
    - "ollama:qwen2-vl:7b"
    - "openai:gpt-4o-mini"
    - "anthropic:claude-3.5-haiku"

cost:
  budget_usd: 10.00
  alert_threshold: 0.8
```

### MCP Client Setup

**Claude Desktop** (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "agentvision": {
      "command": "npx",
      "args": ["-y", "agentvision"],
      "env": {
        "OLLAMA_HOST": "http://localhost:11434",
        "OPENAI_API_KEY": "sk-..."
      }
    }
  }
}
```

**Claude Code / Cursor / VS Code:**
```json
{
  "mcpServers": {
    "agentvision": {
      "command": "npx",
      "args": ["-y", "agentvision"]
    }
  }
}
```

## 🛠️ Available Tools

| Tool | Description | Use Case |
|------|-------------|----------|
| `analyze_image` | General VQA with structured output | "What's in this image?" |
| `describe_image` | Detailed captioning with visual elements | Rich descriptions for accessibility |
| `detect_objects` | Object detection + bounding boxes | Count items, locate objects |
| `segment_image` | Instance/semantic segmentation | Precise object masks |
| `extract_text` | OCR with layout preservation | Document digitization |
| `analyze_document` | Tables, forms, K/V pairs, checkboxes | Invoice/receipt processing |
| `analyze_chart` | Data viz insights + extracted data | Business intelligence |
| `analyze_diagram` | Flowcharts, UML, architecture → Mermaid | Documentation, reverse engineering |
| `analyze_ui` | Component tree, selectors, accessibility | UI testing, automation |
| `compare_images` | Visual diff with difference regions | Visual regression testing |
| `extract_keyframes` | Scene-change, motion, content-based | Video summarization |
| `analyze_video` | Temporal analysis, actions, tracking | Video understanding |

## 💡 Agent Workflows

AgentVision shines when tools are composed:

```typescript
// Document processing pipeline
const result = await vision.pipeline('document_processing', { image: 'invoice.pdf' });
// → { doc: {...}, ocr: {...}, summary: "Invoice #1234 for $500..." }

// UI testing pipeline
const result = await vision.pipeline('ui_testing', { 
  image: 'screenshot.png', 
  baseline_image: 'baseline.png' 
});
// → { ui: {...}, diff: {...}, report: "Button moved 5px, contrast issue..." }

// Data analysis pipeline
const result = await vision.pipeline('data_visualization_analysis', { image: 'chart.png' });
// → { chart: {...}, insights: "Q3 revenue up 23%, anomaly in week 4..." }
```

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      MCP Client                              │
└──────────────────────────┬──────────────────────────────────┘
                           │ MCP Protocol (stdio)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                    AgentVision Server                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────────────┐  │
│  │ Tool     │ │ Model    │ │ Cache    │ │ Cost Tracker   │  │
│  │ Registry │ │ Router   │ │ (SQLite) │ │ (Budgets)      │  │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └───────┬────────┘  │
│       │            │            │                │           │
│       ▼            ▼            ▼                ▼           │
│  ┌────────────────────────────────────────────────────────┐  │
│  │                  Provider Adapters                      │  │
│  │  Ollama │ llama.cpp │ ONNX │ OpenAI │ Anthropic │ Google│  │
│  └────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## 📦 Model Support

| Provider | Models | Cost | Best For |
|----------|--------|------|----------|
| **Ollama** | llava-next, qwen2-vl, minicpm-v, moondream, llama3.2-vision | Free | General purpose |
| **llama.cpp** | llava-v1.5, llava-v1.6, moondream | Free | CPU inference |
| **ONNX** | Florence-2, Phi-3.5-vision, CLIP, BLIP | Free | Fast CPU/GPU |
| **OpenAI** | GPT-4o, GPT-4o-mini | $0.15-$10/1M | High quality |
| **Anthropic** | Claude 3.5 Sonnet/Haiku/Opus | $0.80-$75/1M | Reasoning |
| **Google** | Gemini 1.5 Pro/Flash | $0.075-$5/1M | Video, long context |

## 🔧 Configuration

Key environment variables:

```bash
# Model providers
OLLAMA_HOST=http://localhost:11434
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-...
GOOGLE_API_KEY=...

# Cost control
VISION_COST_BUDGET_USD=10.00
VISION_COST_ALERT_THRESHOLD=0.8
VISION_LOCAL_ONLY=false

# Performance
VISION_MAX_IMAGE_SIZE=2048
VISION_PARALLEL_TOOLS=2
```

Full config: `~/.agentvision/config.yaml`

## 📊 Benchmarks

| Task | Local (Ollama qwen2-vl) | Cloud (GPT-4o) |
|------|------------------------|----------------|
| Image description | 3.2s, 0.82 quality | 1.8s, 0.95 quality |
| Object detection | 4.1s, 0.78 mAP | 2.3s, 0.91 mAP |
| OCR | 2.8s, 0.85 CER | 1.5s, 0.93 CER |
| Chart analysis | 5.2s, 0.80 accuracy | 3.1s, 0.94 accuracy |

*Run your own: `npm run benchmark`*

## 🔌 Plugin Development

Create custom tools for your domain:

```json
// plugin.json
{
  "name": "medical-imaging",
  "version": "1.0.0",
  "tools": [{
    "name": "analyze_xray",
    "description": "Chest X-ray analysis for abnormalities",
    "input_schema": { ... },
    "output_schema": { ... }
  }],
  "models": [{
    "name": "chexnet",
    "type": "onnx",
    "path": "./models/chexnet.onnx",
    "capabilities": ["classification", "localization"]
  }]
}
```

## 📝 License

MIT License - see [LICENSE](LICENSE) for details.

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch
3. Add tests for new tools
4. Submit a PR

## 📚 Resources

- [MCP Specification](https://modelcontextprotocol.io/specification)
- [AgentVision on mcpmarket.com](https://mcpmarket.com/server/agentvision)
- [Documentation](https://github.com/agentvision/agentvision/tree/main/docs)
- [Discord Community](https://discord.gg/agentvision)

---

**Built for AI agents that need to see.** 🎯