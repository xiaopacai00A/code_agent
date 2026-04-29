import { createOpenAI } from '@ai-sdk/openai';

/**
 * Create a custom Qwen provider for Vercel AI SDK
 * Uses Alibaba Cloud's DashScope API with OpenAI-compatible mode
 * 
 * @param apiKey - Your Alibaba Cloud API key (DashScope)
 * @returns A configured Qwen provider instance
 */
export function createQwen(apiKey: string) {
  const provider = createOpenAI({
    apiKey,
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    name: 'qwen',
  });
  
  // Force use chat/completions endpoint instead of responses API
  // DashScope compatible mode doesn't support /v1/responses endpoint
  return (modelId: string) => provider.chat(modelId as any);
}

/**
 * Pre-configured Qwen provider using environment variable
 * Requires DASHSCOPE_API_KEY environment variable to be set
 */
// export const qwen = createQwen(process.env.DASHSCOPE_API_KEY || '');
export const qwen = createQwen(process.env.DASHSCOPE_API_KEY || 'sk-a53e22cf4091401c9b1500d11fee6425');
/**
 * Available Qwen models
 */
export const QwenModels = {
  // Qwen3 Coder models
  QWEN3_CODER_32B: 'qwen3-coder-plus',
  QWEN3_CODER_7B: 'qwen-coder-turbo-latest',
  
  // Other popular Qwen models
  QWEN_TURBO: 'qwen-turbo',
  QWEN_PLUS: 'qwen-plus',
  QWEN_MAX: 'qwen-max',
  QWEN_LONG: 'qwen-long',
} as const;

export type QwenModelId = typeof QwenModels[keyof typeof QwenModels];

