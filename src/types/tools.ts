// ============================================================================
// Shared TypeScript Types & JSON Schemas for All Vision Tools
// ============================================================================

// Base interfaces
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NormalizedBoundingBox {
  x: number; // 0-1
  y: number; // 0-1
  width: number; // 0-1
  height: number; // 0-1
}

export interface ModelInfo {
  name: string;
  provider: string;
  version?: string;
  capabilities: string[];
  max_tokens?: number;
  input_cost_per_1m?: number;
  output_cost_per_1m?: number;
}

// ============================================================================
// Tool Input/Output Types
// ============================================================================

// --- analyze_image ---
export interface AnalyzeImageInput {
  image: string; // path, URL, or base64
  prompt?: string;
  model?: string;
  max_tokens?: number;
  temperature?: number;
}

export interface ImageAnalysis {
  description: string;
  objects: string[];
  scene: string;
  colors: string[];
  text_content: string;
  confidence: number;
  model_used: string;
  tokens_used: number;
  latency_ms: number;
}

// --- describe_image ---
export type DetailLevel = 'brief' | 'standard' | 'detailed' | 'exhaustive';

export interface DescribeImageInput {
  image: string;
  detail_level?: DetailLevel;
  focus?: string;
}

export interface VisualElements {
  foreground: string[];
  background: string[];
  lighting: string;
  composition: string;
  style: string;
}

export interface ImageDescription {
  caption: string;
  detailed_description: string;
  visual_elements: VisualElements;
  detected_text: string;
  model_used: string;
  tokens_used: number;
}

// --- detect_objects ---
export interface DetectObjectsInput {
  image: string;
  classes?: string[];
  confidence_threshold?: number;
  max_objects?: number;
  return_crops?: boolean;
}

export interface ObjectDetection {
  class: string;
  confidence: number;
  bbox: BoundingBox;
  bbox_normalized: NormalizedBoundingBox;
  crop_base64?: string;
}

// --- segment_image ---
export type SegmentationMode = 'instance' | 'semantic' | 'panoptic';

export interface SegmentImageInput {
  image: string;
  mode?: SegmentationMode;
  classes?: string[];
}

export interface SegmentationMask {
  class: string;
  confidence: number;
  mask_rle: string;
  bbox: BoundingBox;
  area: number;
}

// --- extract_text ---
export interface ExtractTextInput {
  image: string;
  languages?: string[];
  preserve_layout?: boolean;
  detect_orientation?: boolean;
  return_confidence?: boolean;
}

export interface Word {
  text: string;
  bbox: BoundingBox;
  confidence: number;
}

export interface TextLine {
  text: string;
  bbox: BoundingBox;
  words: Word[];
}

export interface TextBlock {
  text: string;
  bbox: BoundingBox;
  confidence: number;
  lines: TextLine[];
}

export interface OCRResult {
  text: string;
  blocks: TextBlock[];
  language_detected: string;
  orientation: number;
}

// --- analyze_document ---
export type DocumentType = 'auto' | 'invoice' | 'receipt' | 'form' | 'table' | 'letter' | 'id_card' | 'contract';

export interface AnalyzeDocumentInput {
  image: string;
  document_type?: DocumentType;
  extract_tables?: boolean;
  extract_key_value_pairs?: boolean;
  extract_checkboxes?: boolean;
}

export interface Table {
  headers: string[];
  rows: string[][];
  bbox: BoundingBox;
  confidence: number;
}

export interface Checkbox {
  label: string;
  checked: boolean;
  bbox: BoundingBox;
  confidence: number;
}

export interface SignatureRegion {
  bbox: BoundingBox;
  confidence: number;
}

export interface DocumentAnalysis {
  document_type: string;
  text: string;
  tables: Table[];
  key_value_pairs: Record<string, string>;
  checkboxes: Checkbox[];
  signature_regions: SignatureRegion[];
  fields: Record<string, { value: string; confidence: number }>;
}

// --- analyze_chart ---
export type ChartType = 'auto' | 'bar' | 'line' | 'pie' | 'scatter' | 'heatmap' | 'area' | 'histogram' | 'box';

export interface AnalyzeChartInput {
  image: string;
  chart_type?: ChartType;
  extract_data?: boolean;
  analyze_trends?: boolean;
}

export interface Axis {
  label: string;
  type: string;
  range: [number, number];
}

export interface Series {
  name: string;
  data: [number, number][];
  color: string;
  type: string;
}

export interface Trend {
  series: string;
  trend: string;
  slope: number;
  significance: number;
}

export interface Anomaly {
  point: [number, number];
  series: string;
  severity: string;
}

export interface ChartAnalysis {
  chart_type: string;
  title: string;
  axes: { x: Axis; y: Axis };
  series: Series[];
  extracted_data: number[][];
  trends: Trend[];
  anomalies: Anomaly[];
  insights: string[];
  business_impact: string;
}

// --- analyze_diagram ---
export type DiagramType = 'auto' | 'flowchart' | 'architecture' | 'uml' | 'er' | 'sequence' | 'network' | 'mindmap';

export interface AnalyzeDiagramInput {
  image: string;
  diagram_type?: DiagramType;
  extract_mermaid?: boolean;
  extract_elements?: boolean;
}

export interface DiagramElement {
  id: string;
  type: string;
  label: string;
  bbox: BoundingBox;
  connections: string[];
}

export interface DiagramRelationship {
  from: string;
  to: string;
  type: string;
  label: string;
}

export interface DiagramAnalysis {
  diagram_type: string;
  title: string;
  mermaid_code: string;
  elements: DiagramElement[];
  relationships: DiagramRelationship[];
  description: string;
  complexity_score: number;
}

// --- analyze_ui ---
export type Platform = 'auto' | 'web' | 'mobile' | 'desktop';

export interface AnalyzeUIInput {
  image: string;
  platform?: Platform;
  extract_components?: boolean;
  check_accessibility?: boolean;
  generate_selectors?: boolean;
}

export interface ComponentState {
  enabled: boolean;
  visible: boolean;
  focused: boolean;
}

export interface AccessibilityInfo {
  role: string;
  aria_label: string;
  issues: string[];
}

export interface Selectors {
  css: string;
  xpath: string;
  test_id: string;
}

export interface UIComponent {
  type: string;
  label: string;
  bbox: BoundingBox;
  selectors: Selectors;
  state: ComponentState;
  accessibility: AccessibilityInfo;
}

export interface ColorScheme {
  primary: string;
  background: string;
  contrast_ratio: number;
}

export interface UIAnalysis {
  platform: string;
  components: UIComponent[];
  layout: { type: string; breakpoints: string[] };
  color_scheme: ColorScheme;
  accessibility_score: number;
  issues: string[];
}

// --- compare_images ---
export type DiffMode = 'pixel' | 'perceptual' | 'structural' | 'semantic';

export interface CompareImagesInput {
  image_a: string;
  image_b: string;
  mode?: DiffMode;
  threshold?: number;
  highlight_differences?: boolean;
  ignore_regions?: BoundingBox[];
}

export interface DifferenceRegion {
  bbox: BoundingBox;
  type: 'added' | 'removed' | 'modified' | 'color_shift';
  magnitude: number;
}

export interface VisualDiff {
  similarity_score: number;
  difference_count: number;
  difference_regions: DifferenceRegion[];
  diff_image_base64?: string;
  semantic_summary: string;
}

// --- extract_keyframes ---
export type KeyframeStrategy = 'uniform' | 'scene_change' | 'motion' | 'content' | 'keyframe';
export type KeyframeOutputFormat = 'base64' | 'paths' | 'both';

export interface ExtractKeyframesInput {
  video: string;
  strategy?: KeyframeStrategy;
  max_frames?: number;
  min_interval_seconds?: number;
  output_format?: KeyframeOutputFormat;
}

export interface Keyframe {
  timestamp: number;
  frame_number: number;
  image_base64?: string;
  image_path?: string;
  scene_score: number;
  motion_score: number;
  description: string;
}

// --- analyze_video ---
export type VideoAnalysisType = 'summary' | 'action_recognition' | 'object_tracking' | 'scene_understanding' | 'anomaly_detection';

export interface AnalyzeVideoInput {
  video: string;
  keyframes?: Keyframe[];
  analysis_type?: VideoAnalysisType;
  prompt?: string;
  sample_rate_fps?: number;
}

export interface Scene {
  start: number;
  end: number;
  description: string;
  keyframe_timestamp: number;
}

export interface Action {
  timestamp: number;
  action: string;
  confidence: number;
  actors: string[];
}

export interface TrackedObject {
  id: string;
  class: string;
  trajectory: [number, number][];
  timestamps: number[];
}

export interface VideoAnomaly {
  timestamp: number;
  type: string;
  description: string;
  severity: string;
}

export interface VideoAnalysis {
  duration_seconds: number;
  summary: string;
  scenes: Scene[];
  actions: Action[];
  objects_tracked: TrackedObject[];
  anomalies: VideoAnomaly[];
  transcript?: string;
}

// ============================================================================
// Tool Registry Types
// ============================================================================

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: object; // JSON Schema
  outputSchema: object; // JSON Schema
}

export interface ToolContext {
  sessionId: string;
  projectId?: string;
  config: any;
  cache: any;
  costTracker: any;
  modelRouter: any;
}

export type ToolExecutor<TInput, TOutput> = (
  input: TInput,
  context: ToolContext
) => Promise<TOutput>;

export interface VisionTool<TInput = any, TOutput = any> {
  definition: ToolDefinition;
  execute: ToolExecutor<TInput, TOutput>;
}

// ============================================================================
// JSON Schemas for MCP Tool Registration
// ============================================================================

export const ToolSchemas = {
  analyze_image: {
    input: {
      type: 'object',
      properties: {
        image: { type: 'string', description: 'Image path, URL, or base64' },
        prompt: { type: 'string', description: 'Analysis prompt' },
        model: { type: 'string', description: 'Override model' },
        max_tokens: { type: 'number', default: 1000 },
        temperature: { type: 'number', default: 0.1 },
      },
      required: ['image'],
    },
    output: {
      type: 'object',
      properties: {
        description: { type: 'string' },
        objects: { type: 'array', items: { type: 'string' } },
        scene: { type: 'string' },
        colors: { type: 'array', items: { type: 'string' } },
        text_content: { type: 'string' },
        confidence: { type: 'number' },
        model_used: { type: 'string' },
        tokens_used: { type: 'number' },
        latency_ms: { type: 'number' },
      },
    },
  },

  describe_image: {
    input: {
      type: 'object',
      properties: {
        image: { type: 'string' },
        detail_level: { type: 'string', enum: ['brief', 'standard', 'detailed', 'exhaustive'] },
        focus: { type: 'string' },
      },
      required: ['image'],
    },
    output: {
      type: 'object',
      properties: {
        caption: { type: 'string' },
        detailed_description: { type: 'string' },
        visual_elements: {
          type: 'object',
          properties: {
            foreground: { type: 'array', items: { type: 'string' } },
            background: { type: 'array', items: { type: 'string' } },
            lighting: { type: 'string' },
            composition: { type: 'string' },
            style: { type: 'string' },
          },
        },
        detected_text: { type: 'string' },
        model_used: { type: 'string' },
        tokens_used: { type: 'number' },
      },
    },
  },

  detect_objects: {
    input: {
      type: 'object',
      properties: {
        image: { type: 'string' },
        classes: { type: 'array', items: { type: 'string' } },
        confidence_threshold: { type: 'number', default: 0.5 },
        max_objects: { type: 'number', default: 50 },
        return_crops: { type: 'boolean', default: false },
      },
      required: ['image'],
    },
    output: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          class: { type: 'string' },
          confidence: { type: 'number' },
          bbox: {
            type: 'object',
            properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } },
          },
          bbox_normalized: {
            type: 'object',
            properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } },
          },
          crop_base64: { type: 'string' },
        },
      },
    },
  },

  extract_text: {
    input: {
      type: 'object',
      properties: {
        image: { type: 'string' },
        languages: { type: 'array', items: { type: 'string' }, default: ['en'] },
        preserve_layout: { type: 'boolean', default: true },
        detect_orientation: { type: 'boolean', default: true },
        return_confidence: { type: 'boolean', default: true },
      },
      required: ['image'],
    },
    output: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        blocks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              bbox: { type: 'object' },
              confidence: { type: 'number' },
              lines: { type: 'array' },
            },
          },
        },
        language_detected: { type: 'string' },
        orientation: { type: 'number' },
      },
    },
  },
} as const;

// ============================================================================
// Utility Types
// ============================================================================

export type ToolName = keyof typeof ToolSchemas;

export type ToolInput<T extends ToolName> = T extends 'analyze_image' ? AnalyzeImageInput :
  T extends 'describe_image' ? DescribeImageInput :
  T extends 'detect_objects' ? DetectObjectsInput :
  T extends 'segment_image' ? SegmentImageInput :
  T extends 'extract_text' ? ExtractTextInput :
  T extends 'analyze_document' ? AnalyzeDocumentInput :
  T extends 'analyze_chart' ? AnalyzeChartInput :
  T extends 'analyze_diagram' ? AnalyzeDiagramInput :
  T extends 'analyze_ui' ? AnalyzeUIInput :
  T extends 'compare_images' ? CompareImagesInput :
  T extends 'extract_keyframes' ? ExtractKeyframesInput :
  T extends 'analyze_video' ? AnalyzeVideoInput :
  never;

export type ToolOutput<T extends ToolName> = T extends 'analyze_image' ? ImageAnalysis :
  T extends 'describe_image' ? ImageDescription :
  T extends 'detect_objects' ? ObjectDetection[] :
  T extends 'segment_image' ? SegmentationMask[] :
  T extends 'extract_text' ? OCRResult :
  T extends 'analyze_document' ? DocumentAnalysis :
  T extends 'analyze_chart' ? ChartAnalysis :
  T extends 'analyze_diagram' ? DiagramAnalysis :
  T extends 'analyze_ui' ? UIAnalysis :
  T extends 'compare_images' ? VisualDiff :
  T extends 'extract_keyframes' ? Keyframe[] :
  T extends 'analyze_video' ? VideoAnalysis :
  never;