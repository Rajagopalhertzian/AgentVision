# AgentVision - Technical Specification

## 1. MCP Tool Definitions

Each tool follows this interface:

```typescript
interface VisionTool {
  name: string;
  description: string;
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  execute(params: ToolInput, context: ToolContext): Promise<ToolOutput>;
}
```

### 1.1 `analyze_image` - General VQA

**Input:**
```json
{
  "image": "string (path, URL, or base64)",
  "prompt": "string (optional, default: 'Describe this image in detail.')",
  "model": "string (optional, overrides router)",
  "max_tokens": "number (optional, default: 1000)",
  "temperature": "number (optional, default: 0.1)"
}
```

**Output (`ImageAnalysis`):**
```json
{
  "description": "string",
  "objects": ["string"],
  "scene": "string",
  "colors": ["string"],
  "text_content": "string (if any)",
  "confidence": "number (0-1)",
  "model_used": "string",
  "tokens_used": "number",
  "latency_ms": "number"
}
```

### 1.2 `describe_image` - Detailed Captioning

**Input:**
```json
{
  "image": "string",
  "detail_level": "enum: brief | standard | detailed | exhaustive",
  "focus": "string (optional, e.g., 'people', 'text', 'objects', 'composition')"
}
```

**Output (`ImageDescription`):**
```json
{
  "caption": "string",
  "detailed_description": "string",
  "visual_elements": {
    "foreground": ["string"],
    "background": ["string"],
    "lighting": "string",
    "composition": "string",
    "style": "string"
  },
  "detected_text": "string",
  "model_used": "string",
  "tokens_used": "number"
}
```

### 1.3 `detect_objects` - Object Detection

**Input:**
```json
{
  "image": "string",
  "classes": "string[] (optional, filter to specific classes)",
  "confidence_threshold": "number (default: 0.5)",
  "max_objects": "number (default: 50)",
  "return_crops": "boolean (default: false)"
}
```

**Output (`ObjectDetection[]`):**
```json
[
  {
    "class": "string",
    "confidence": "number",
    "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
    "bbox_normalized": { "x": "number", "y": "number", "width": "number", "height": "number" },
    "crop_base64": "string (optional)"
  }
]
```

### 1.4 `segment_image` - Segmentation

**Input:**
```json
{
  "image": "string",
  "mode": "enum: instance | semantic | panoptic",
  "classes": "string[] (optional)"
}
```

**Output (`SegmentationMask[]`):**
```json
[
  {
    "class": "string",
    "confidence": "number",
    "mask_rle": "string (run-length encoding)",
    "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
    "area": "number"
  }
]
```

### 1.5 `extract_text` - OCR

**Input:**
```json
{
  "image": "string",
  "languages": "string[] (default: ['en'])",
  "preserve_layout": "boolean (default: true)",
  "detect_orientation": "boolean (default: true)",
  "return_confidence": "boolean (default: true)"
}
```

**Output (`OCRResult`):**
```json
{
  "text": "string",
  "blocks": [
    {
      "text": "string",
      "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
      "confidence": "number",
      "lines": [
        {
          "text": "string",
          "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
          "words": [
            { "text": "string", "bbox": {...}, "confidence": "number" }
          ]
        }
      ]
    }
  ],
  "language_detected": "string",
  "orientation": "number"
}
```

### 1.6 `analyze_document` - Document Understanding

**Input:**
```json
{
  "image": "string",
  "document_type": "enum: auto | invoice | receipt | form | table | letter | id_card | contract",
  "extract_tables": "boolean (default: true)",
  "extract_key_value_pairs": "boolean (default: true)",
  "extract_checkboxes": "boolean (default: true)"
}
```

**Output (`DocumentAnalysis`):**
```json
{
  "document_type": "string",
  "text": "string",
  "tables": [
    {
      "headers": ["string"],
      "rows": [["string"]],
      "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
      "confidence": "number"
    }
  ],
  "key_value_pairs": { "string": "string" },
  "checkboxes": [
    { "label": "string", "checked": "boolean", "bbox": {...}, "confidence": "number" }
  ],
  "signature_regions": [{ "bbox": {...}, "confidence": "number" }],
  "fields": { "string": { "value": "string", "confidence": "number" } }
}
```

### 1.7 `analyze_chart` - Data Visualization

**Input:**
```json
{
  "image": "string",
  "chart_type": "enum: auto | bar | line | pie | scatter | heatmap | area | histogram | box",
  "extract_data": "boolean (default: true)",
  "analyze_trends": "boolean (default: true)"
}
```

**Output (`ChartAnalysis`):**
```json
{
  "chart_type": "string",
  "title": "string",
  "axes": {
    "x": { "label": "string", "type": "string", "range": [number, number] },
    "y": { "label": "string", "type": "string", "range": [number, number] }
  },
  "series": [
    {
      "name": "string",
      "data": [[number, number]],
      "color": "string",
      "type": "string"
    }
  ],
  "extracted_data": "number[][]",
  "trends": [
    { "series": "string", "trend": "string", "slope": "number", "significance": "number" }
  ],
  "anomalies": [
    { "point": [number, number], "series": "string", "severity": "string" }
  ],
  "insights": ["string"],
  "business_impact": "string"
}
```

### 1.8 `analyze_diagram` - Diagram Understanding

**Input:**
```json
{
  "image": "string",
  "diagram_type": "enum: auto | flowchart | architecture | uml | er | sequence | network | mindmap",
  "extract_mermaid": "boolean (default: true)",
  "extract_elements": "boolean (default: true)"
}
```

**Output (`DiagramAnalysis`):**
```json
{
  "diagram_type": "string",
  "title": "string",
  "mermaid_code": "string",
  "elements": [
    {
      "id": "string",
      "type": "string",
      "label": "string",
      "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
      "connections": ["string"]
    }
  ],
  "relationships": [
    { "from": "string", "to": "string", "type": "string", "label": "string" }
  ],
  "description": "string",
  "complexity_score": "number"
}
```

### 1.9 `analyze_ui` - UI/Screenshot Analysis

**Input:**
```json
{
  "image": "string",
  "platform": "enum: auto | web | mobile | desktop",
  "extract_components": "boolean (default: true)",
  "check_accessibility": "boolean (default: true)",
  "generate_selectors": "boolean (default: true)"
}
```

**Output (`UIAnalysis`):**
```json
{
  "platform": "string",
  "components": [
    {
      "type": "string (button, input, link, image, text, container, etc.)",
      "label": "string",
      "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
      "selectors": { "css": "string", "xpath": "string", "test_id": "string" },
      "state": { "enabled": "boolean", "visible": "boolean", "focused": "boolean" },
      "accessibility": { "role": "string", "aria_label": "string", "issues": ["string"] }
    }
  ],
  "layout": { "type": "string", "breakpoints": ["string"] },
  "color_scheme": { "primary": "string", "background": "string", "contrast_ratio": "number" },
  "accessibility_score": "number",
  "issues": ["string"]
}
```

### 1.10 `compare_images` - Visual Diff

**Input:**
```json
{
  "image_a": "string",
  "image_b": "string",
  "mode": "enum: pixel | perceptual | structural | semantic",
  "threshold": "number (default: 0.1)",
  "highlight_differences": "boolean (default: true)",
  "ignore_regions": "bbox[] (optional)"
}
```

**Output (`VisualDiff`):**
```json
{
  "similarity_score": "number (0-1)",
  "difference_count": "number",
  "difference_regions": [
    {
      "bbox": { "x": "number", "y": "number", "width": "number", "height": "number" },
      "type": "string (added | removed | modified | color_shift)",
      "magnitude": "number"
    }
  ],
  "diff_image_base64": "string (optional)",
  "semantic_summary": "string"
}
```

### 1.11 `extract_keyframes` - Video Keyframe Extraction

**Input:**
```json
{
  "video": "string (path or URL)",
  "strategy": "enum: uniform | scene_change | motion | content | keyframe",
  "max_frames": "number (default: 20)",
  "min_interval_seconds": "number (default: 1)",
  "output_format": "enum: base64 | paths | both"
}
```

**Output (`Keyframe[]`):**
```json
[
  {
    "timestamp": "number (seconds)",
    "frame_number": "number",
    "image_base64": "string (optional)",
    "image_path": "string (optional)",
    "scene_score": "number",
    "motion_score": "number",
    "description": "string"
  }
]
```

### 1.12 `analyze_video` - Video Analysis

**Input:**
```json
{
  "video": "string",
  "keyframes": "Keyframe[] (optional, from extract_keyframes)",
  "analysis_type": "enum: summary | action_recognition | object_tracking | scene_understanding | anomaly_detection",
  "prompt": "string (optional)",
  "sample_rate_fps": "number (default: 1)"
}
```

**Output (`VideoAnalysis`):**
```json
{
  "duration_seconds": "number",
  "summary": "string",
  "scenes": [
    {
      "start": "number",
      "end": "number",
      "description": "string",
      "keyframe_timestamp": "number"
    }
  ],
  "actions": [
    { "timestamp": "number", "action": "string", "confidence": "number", "actors": ["string"] }
  ],
  "objects_tracked": [
    { "id": "string", "class": "string", "trajectory": [[number, number]], "timestamps": [number] }
  ],
  "anomalies": [
    { "timestamp": "number", "type": "string", "description": "string", "severity": "string" }
  ],
  "transcript": "string (if audio analysis enabled)"
}
```

---

## 2. Model Router Specification

### 2.1 Provider Interface

```typescript
interface VisionProvider {
  name: string;
  type: 'local' | 'cloud';
  models: ModelInfo[];
  
  analyze(image: ImageInput, params: AnalysisParams): Promise<AnalysisResult>;
  detectObjects(image: ImageInput, params: DetectionParams): Promise<DetectionResult>;
  segment(image: ImageInput, params: SegmentationParams): Promise<SegmentationResult>;
  extractText(image: ImageInput, params: OCRParams): Promise<OCRResult>;
  // ... other capabilities
  
  estimateCost(params: any): number;
  estimateLatency(params: any): number;
  healthCheck(): Promise<boolean>;
}
```

### 2.2 Routing Algorithm

```typescript
function selectModel(task: Task, constraints: Constraints): Provider {
  const candidates = registry.getProvidersForTask(task);
  
  // Filter by constraints
  let filtered = candidates.filter(p => 
    p.type === 'local' || !constraints.localOnly
  ).filter(p => 
    p.estimateCost(task) <= constraints.maxCost
  ).filter(p => 
    p.estimateLatency(task) <= constraints.maxLatency
  );
  
  // Score remaining
  const scored = filtered.map(p => ({
    provider: p,
    score: calculateScore(p, task, constraints)
  }));
  
  // Sort by score, return best
  return scored.sort((a, b) => b.score - a.score)[0].provider;
}
```

### 2.3 Fallback Chain

Configured in `agentvision.yaml`:
```yaml
models:
  fallback_chain:
    - "ollama:llava-next"
    - "ollama:qwen2-vl:7b"
    - "llama-cpp:llava-v1.6"
    - "onnx:florence-2"
    - "openai:gpt-4o-mini"
    - "anthropic:claude-3.5-sonnet"
```

On failure (timeout, error, rate limit), automatically tries next in chain.

---

## 3. Cache Specification

### 3.1 Cache Key

```
SHA256(image_hash + prompt + model_name + model_version + tool_name + tool_params)
```

### 3.2 Cache Entry

```typescript
interface CacheEntry {
  key: string;
  image_hash: string;        // SHA256 of image bytes
  prompt: string;
  model: string;
  tool: string;
  params_hash: string;       // SHA256 of JSON.stringify(params)
  result: any;
  created_at: number;        // Unix timestamp
  accessed_at: number;
  access_count: number;
  size_bytes: number;
  model_version: string;
}
```

### 3.3 Cache Policies

- **TTL**: Configurable (default 30 days)
- **Max Size**: Configurable (default 5 GB)
- **Eviction**: LRU when max size exceeded
- **Warming**: On startup, pre-load frequently used entries
- **Invalidation**: On model version change, config change

---

## 4. Cost Tracking Specification

### 4.1 Cost Event

```typescript
interface CostEvent {
  id: string;
  timestamp: number;
  session_id: string;
  project_id: string | null;
  tool: string;
  model: string;
  provider: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cost_usd: number;
  image_hash: string;
  cache_hit: boolean;
  latency_ms: number;
}
```

### 4.2 Pricing Table (configurable)

```yaml
pricing:
  ollama: { input: 0, output: 0 }
  llama_cpp: { input: 0, output: 0 }
  onnx: { input: 0, output: 0 }
  openai:
    gpt-4o: { input: 2.50, output: 10.00 }  # per 1M tokens
    gpt-4o-mini: { input: 0.15, output: 0.60 }
  anthropic:
    claude-3.5-sonnet: { input: 3.00, output: 15.00 }
  google:
    gemini-1.5-pro: { input: 1.25, output: 5.00 }
```

### 4.3 Budget Enforcement

- **Session budget**: Warn at 80%, block at 100%
- **Project budget**: Same
- **Daily budget**: Rolling window
- **Alerts**: Webhook, console, log file

---

## 5. Pipeline API Specification

### 5.1 Pipeline Definition

```typescript
interface PipelineStep {
  tool: string;
  params: Record<string, any>;
  input_from: string | string[];  // previous step output keys
  output_as: string;              // key for this step's output
  condition?: string;             // optional: skip if condition fails
}

interface Pipeline {
  name: string;
  steps: PipelineStep[];
  input_schema: JSONSchema;
  output_schema: JSONSchema;
}
```

### 5.2 Example Pipeline

```json
{
  "name": "document_processing",
  "steps": [
    { "tool": "analyze_document", "params": {}, "input_from": "image", "output_as": "doc" },
    { "tool": "extract_text", "params": { "preserve_layout": true }, "input_from": "image", "output_as": "ocr" },
    { "tool": "analyze_image", "params": { "prompt": "Summarize the key findings from this document" }, "input_from": ["doc", "ocr"], "output_as": "summary" }
  ]
}
```

### 5.3 Execution

```typescript
async function executePipeline(pipeline: Pipeline, input: any): Promise<PipelineResult> {
  const context = { ...input, $steps: {} };
  
  for (const step of pipeline.steps) {
    const stepInput = resolveInputs(step.input_from, context);
    const result = await toolRegistry.execute(step.tool, { ...step.params, ...stepInput });
    context.$steps[step.output_as] = result;
  }
  
  return { steps: context.$steps, final: context.$steps[pipeline.steps.last().output_as] };
}
```

---

## 6. Plugin System Specification

### 6.1 Plugin Manifest

```json
{
  "name": "my-vision-plugin",
  "version": "1.0.0",
  "description": "Custom vision tools for medical imaging",
  "author": "Your Name",
  "license": "MIT",
  "tools": [
    {
      "name": "analyze_xray",
      "description": "Analyze chest X-ray for abnormalities",
      "input_schema": { ... },
      "output_schema": { ... }
    }
  ],
  "models": [
    {
      "name": "chexnet",
      "type": "onnx",
      "path": "./models/chexnet.onnx",
      "capabilities": ["classification", "localization"]
    }
  ],
  "hooks": {
    "pre_process": "./hooks/preprocess.js",
    "post_process": "./hooks/postprocess.js"
  }
}
```

### 6.2 Plugin API

```typescript
interface Plugin {
  name: string;
  version: string;
  tools: Map<string, VisionTool>;
  models: Map<string, VisionProvider>;
  hooks: PluginHooks;
  
  initialize(context: PluginContext): Promise<void>;
  shutdown(): Promise<void>;
}
```

---

## 7. Configuration Schema

```typescript
interface AgentVisionConfig {
  models: {
    default: string;
    fallback_chain: string[];
    preferences: {
      local_first: boolean;
      max_cost_per_call: number;
      max_latency_ms: number;
      quality_threshold: number;
    };
  };
  cache: {
    enabled: boolean;
    ttl_days: number;
    max_size_gb: number;
    warm_on_startup: boolean;
    directory: string;
  };
  cost: {
    track: boolean;
    budget_usd: number;
    alert_threshold: number;
    currency: string;
    pricing_overrides: Record<string, { input: number; output: number }>;
  };
  tools: Record<string, ToolConfig>;
  plugins: {
    enabled: boolean;
    directories: string[];
    auto_load: boolean;
  };
  performance: {
    max_image_size: number;
    tile_large_images: boolean;
    parallel_tools: number;
    prefetch_models: string[];
  };
  privacy: {
    local_only: boolean;
    no_cloud_fallback: boolean;
    data_retention_days: number;
    anonymize_logs: boolean;
  };
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error';
    file: string | null;
    console: boolean;
    structured: boolean;
  };
}
```

---

## 8. Error Handling

### 8.1 Error Codes

| Code | HTTP | Description |
|------|------|-------------|
| `MODEL_UNAVAILABLE` | 503 | No provider available for task |
| `IMAGE_TOO_LARGE` | 413 | Image exceeds max size after tiling |
| `UNSUPPORTED_FORMAT` | 415 | Image format not supported |
| `CACHE_ERROR` | 500 | Cache read/write failed |
| `COST_EXCEEDED` | 402 | Budget exceeded |
| `TIMEOUT` | 504 | Model inference timeout |
| `INVALID_PARAMS` | 400 | Tool parameter validation failed |
| `PROVIDER_ERROR` | 502 | Upstream provider error |
| `PLUGIN_ERROR` | 500 | Plugin execution failed |

### 8.2 Retry Policy

- **Transient errors** (timeout, rate limit, network): 3 retries with exponential backoff
- **Model errors**: Try next in fallback chain
- **Validation errors**: No retry, return 400 immediately

---

## 9. Security Considerations

- **Image sanitization**: Strip EXIF, validate format, size limits
- **Path traversal**: Resolve paths, restrict to allowed directories
- **URL fetching**: Timeout, size limit, allowlist domains
- **Model isolation**: Each provider in separate process (future)
- **Audit logging**: All tool calls logged with hash (no image data)
- **Data retention**: Auto-delete cache entries after TTL

---

## 10. Performance Targets

| Metric | Target |
|--------|--------|
| Cold start (no cache) | < 2s |
| Warm start (cache hit) | < 100ms |
| Local inference (7B model) | < 10s |
| Cloud inference | < 5s |
| Cache hit rate | > 60% |
| Memory usage (idle) | < 200MB |
| Memory usage (inference) | < 4GB |
| Concurrent requests | 10+ |

---

## 11. Testing Requirements

### 11.1 Unit Tests (per tool)
- Valid input → expected output schema
- Invalid input → validation error
- Edge cases (empty image, huge image, corrupt image)
- Mock provider responses

### 11.2 Integration Tests
- Full MCP server lifecycle
- Tool registration and discovery
- Cache read/write/hit/miss
- Cost tracking accuracy
- Fallback chain execution
- Plugin loading

### 11.3 Benchmark Tests
- Accuracy on labeled datasets (COCO, DocVQA, ChartQA, etc.)
- Latency vs model size
- Cost per task type
- Cache effectiveness

---

## 12. Release Checklist

- [ ] All 12 tools implemented with tests
- [ ] Model router with 3+ local providers + 3 cloud fallbacks
- [ ] Cache with TTL, LRU, warming
- [ ] Cost tracking with budgets/alerts
- [ ] Pipeline API with state management
- [ ] Plugin SDK with example plugin
- [ ] Configuration validation + hot reload
- [ ] Cross-platform builds (Win, Linux, macOS)
- [ ] Documentation: quickstart, tool reference, config, plugins
- [ ] Benchmarks published
- [ ] mcpmarket.com submission ready
- [ ] npm package published
- [ ] GitHub release with binaries