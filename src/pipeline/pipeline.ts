// ============================================================================
// Pipeline API - Tool Composition for Agents
// ============================================================================

import { ToolRegistry } from '../core/registry.js';
import { ToolContext, ToolName, ToolInput, ToolOutput } from '../types/tools.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:pipeline' });

export interface PipelineStep {
  tool: string; // Use string to avoid TypeScript inference narrowing of ToolName
  params: Record<string, any>;
  input_from: string | string[];  // Previous step output keys
  output_as: string;              // Key for this step's output
  condition?: string;             // Optional: skip if condition fails
}

export interface Pipeline {
  name: string;
  description: string;
  steps: PipelineStep[];
  input_schema: object;
  output_schema: object;
}

export interface PipelineResult {
  steps: Record<string, any>;
  final: any;
  execution_time_ms: number;
  success: boolean;
  error?: string;
}

export class PipelineExecutor {
  private toolRegistry: ToolRegistry;

  constructor(toolRegistry: ToolRegistry) {
    this.toolRegistry = toolRegistry;
  }

  async execute(pipeline: Pipeline, input: Record<string, any>, context: ToolContext): Promise<PipelineResult> {
    const startTime = Date.now();
    const stepResults: Record<string, any> = { ...input };
    let success = true;
    let error: string | undefined;

    logger.info({ pipeline: pipeline.name, steps: pipeline.steps.length }, 'Executing pipeline');

    for (let i = 0; i < pipeline.steps.length; i++) {
      const step = pipeline.steps[i]!;

      try {
        // Check condition
        if (step.condition && !this.evaluateCondition(step.condition, stepResults)) {
          logger.debug({ step: step.tool, condition: step.condition }, 'Step skipped due to condition');
          continue;
        }

        // Resolve inputs from previous steps
        const stepInput = this.resolveInputs(step.input_from, step.params, stepResults);

        logger.debug({ step: step.tool, input_keys: Object.keys(stepInput) }, 'Executing pipeline step');

        // Execute tool - cast tool name to ToolName and input to match tool's expected type
        const result = await this.toolRegistry.execute(step.tool as any, stepInput as any, context);

        // Store result
        stepResults[step.output_as] = result;

        logger.debug({ step: step.tool, output_key: step.output_as }, 'Pipeline step completed');
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
        success = false;
        logger.error({ step: step.tool, error: err }, 'Pipeline step failed');
        break;
      }
    }

    const executionTime = Date.now() - startTime;
    const lastStep = pipeline.steps[pipeline.steps.length - 1];
    const finalKey = lastStep?.output_as || 'result';

    return {
      steps: stepResults,
      final: stepResults[finalKey],
      execution_time_ms: executionTime,
      success,
      error,
    };
  }

  private resolveInputs(
    inputFrom: string | string[],
    params: Record<string, any>,
    stepResults: Record<string, any>
  ): Record<string, any> {
    const sources = Array.isArray(inputFrom) ? inputFrom : [inputFrom];
    const resolved: Record<string, any> = { ...params };

    for (const source of sources) {
      if (stepResults[source] !== undefined) {
        // Merge the step result into input
        if (typeof stepResults[source] === 'object' && stepResults[source] !== null) {
          Object.assign(resolved, stepResults[source]);
        } else {
          resolved[source] = stepResults[source];
        }
      }
    }

    return resolved;
  }

  private evaluateCondition(condition: string, context: Record<string, any>): boolean {
    try {
      // Simple condition evaluation - in production, use a safe expression evaluator
      // For now, support basic checks like "steps.detect_objects.length > 0"
      return new Function('context', `with(context) { return ${condition}; }`)(context);
    } catch {
      logger.warn({ condition }, 'Condition evaluation failed, defaulting to true');
      return true;
    }
  }
}

// Built-in pipelines for common agent workflows
export const BUILTIN_PIPELINES = [
  {
    name: 'document_processing',
    description: 'Extract and analyze document content',
    steps: [
      { tool: 'analyze_document', params: {}, input_from: 'image', output_as: 'doc' },
      { tool: 'extract_text', params: { preserve_layout: true }, input_from: 'image', output_as: 'ocr' },
      { tool: 'analyze_image', params: { prompt: 'Summarize the key findings from this document' }, input_from: ['doc', 'ocr'], output_as: 'summary' },
    ],
    input_schema: { type: 'object', properties: { image: { type: 'string' } }, required: ['image'] },
    output_schema: { type: 'object', properties: { summary: { type: 'string' } } },
  },
  {
    name: 'ui_testing',
    description: 'Analyze UI screenshot for testing',
    steps: [
      { tool: 'analyze_ui', params: { check_accessibility: true, generate_selectors: true }, input_from: 'image', output_as: 'ui' },
      { tool: 'compare_images', params: { mode: 'perceptual', threshold: 0.05 }, input_from: ['image', 'baseline_image'], output_as: 'diff' },
      { tool: 'analyze_image', params: { prompt: 'Identify any visual regressions or accessibility issues' }, input_from: ['ui', 'diff'], output_as: 'report' },
    ],
    input_schema: { type: 'object', properties: { image: { type: 'string' }, baseline_image: { type: 'string' } }, required: ['image'] },
    output_schema: { type: 'object', properties: { report: { type: 'string' } } },
  },
  {
    name: 'data_visualization_analysis',
    description: 'Analyze charts and extract insights',
    steps: [
      { tool: 'analyze_chart', params: { extract_data: true, analyze_trends: true }, input_from: 'image', output_as: 'chart' },
      { tool: 'analyze_image', params: { prompt: 'Provide business insights and recommendations based on this chart analysis' }, input_from: 'chart', output_as: 'insights' },
    ],
    input_schema: { type: 'object', properties: { image: { type: 'string' } }, required: ['image'] },
    output_schema: { type: 'object', properties: { insights: { type: 'string' } } },
  },
  {
    name: 'video_analysis',
    description: 'Extract keyframes and analyze video content',
    steps: [
      { tool: 'extract_keyframes', params: { strategy: 'scene_change', max_frames: 10 }, input_from: 'video', output_as: 'keyframes' },
      { tool: 'analyze_video', params: { analysis_type: 'summary' }, input_from: ['video', 'keyframes'], output_as: 'summary' },
    ],
    input_schema: { type: 'object', properties: { video: { type: 'string' } }, required: ['video'] },
    output_schema: { type: 'object', properties: { summary: { type: 'string' } } },
  },
] as const satisfies readonly Pipeline[];