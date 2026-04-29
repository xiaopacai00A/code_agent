/**
 * Basic Usage Examples for Qwen3 Coder Provider
 * 
 * This file demonstrates common patterns for using the Qwen provider
 * with Vercel AI SDK.
 */

import { generateText, streamText } from 'ai';
import { createQwen, QwenModels } from '../providers/qwen';

// Initialize the provider
const qwen = createQwen(process.env.DASHSCOPE_API_KEY || 'sk-a53e22cf4091401c9b1500d11fee6425');

/**
 * Example 1: Simple code generation
 */
export async function generateCode() {
  const result = await generateText({
    model: qwen(QwenModels.QWEN3_CODER_32B),
    prompt: 'Write a TypeScript function that implements a binary search algorithm',
  });
  
  return result.text;
}

/**
 * Example 2: Code explanation with streaming
 */
export async function explainCodeWithStreaming(code: string) {
  const result = streamText({
    model: qwen(QwenModels.QWEN3_CODER_7B),
    prompt: `Explain this code in detail:\n\n${code}`,
  });
  
  // Stream the response
  for await (const textPart of result.textStream) {
    process.stdout.write(textPart);
  }
  
  return result;
}

/**
 * Example 3: Code review assistant
 */
export async function reviewCode(code: string, language: string) {
  const result = await generateText({
    model: qwen(QwenModels.QWEN3_CODER_32B),
    system: 'You are an expert code reviewer. Provide constructive feedback on code quality, best practices, and potential issues.',
    prompt: `Review this ${language} code:\n\n${code}`,
  });
  
  return result.text;
}

/**
 * Example 4: Multi-turn conversation for debugging
 */
export async function debuggingAssistant(
  errorMessage: string,
  stackTrace: string,
  codeContext: string
) {
  const result = await generateText({
    model: qwen(QwenModels.QWEN3_CODER_32B),
    system: 'You are a debugging assistant. Help identify and fix bugs based on error messages and stack traces.',
    messages: [
      {
        role: 'user',
        content: `I'm getting this error: ${errorMessage}\n\nStack trace:\n${stackTrace}\n\nRelevant code:\n${codeContext}`,
      },
    ],
    temperature: 0.3, // Lower temperature for more focused debugging
  });
  
  return result.text;
}

/**
 * Example 5: Code refactoring suggestions
 */
export async function suggestRefactoring(code: string) {
  const result = await generateText({
    model: qwen(QwenModels.QWEN3_CODER_7B),
    system: 'You are a code refactoring expert. Suggest improvements for code readability, maintainability, and performance.',
    prompt: `Suggest refactoring improvements for this code:\n\n${code}`,
    temperature: 0.5,
  });
  
  return result.text;
}

/**
 * Example 6: Generate unit tests
 */
export async function generateTests(functionCode: string, framework: string = 'jest') {
  const result = await generateText({
    model: qwen(QwenModels.QWEN3_CODER_32B),
    prompt: `Generate comprehensive unit tests using ${framework} for this function:\n\n${functionCode}`,
  });
  
  return result.text;
}

/**
 * Example 7: Streaming with abort control
 */
export async function streamWithAbort(prompt: string) {
  const abortController = new AbortController();
  
  // Set a timeout to abort after 10 seconds
  setTimeout(() => abortController.abort(), 10000);
  
  const result = streamText({
    model: qwen(QwenModels.QWEN3_CODER_7B),
    prompt,
    abortSignal: abortController.signal,
  });
  
  try {
    for await (const textPart of result.textStream) {
      process.stdout.write(textPart);
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.log('\nRequest aborted');
    } else {
      throw error;
    }
  }
}

/**
 * Example 8: Batch processing multiple prompts
 */
export async function batchProcess(prompts: string[]) {
  const results = await Promise.all(
    prompts.map(prompt =>
      generateText({
        model: qwen(QwenModels.QWEN3_CODER_7B),
        prompt,
      })
    )
  );
  
  return results.map(r => r.text);
}

/**
 * Example 9: Using with specific programming languages
 */
export async function generateCodeForLanguage(
  description: string,
  language: 'typescript' | 'python' | 'rust' | 'go'
) {
  const result = await generateText({
    model: qwen(QwenModels.QWEN3_CODER_32B),
    system: `You are an expert ${language} programmer. Generate clean, idiomatic ${language} code.`,
    prompt: description,
  });
  
  return result.text;
}

/**
 * Example 10: Interactive coding session
 */
export async function interactiveCodingSession() {
  const conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  
  // Simulated conversation turns
  const userMessages = [
    'Create a class for a user profile',
    'Add a method to validate email addresses',
    'Add error handling to the validation method',
  ];
  
  for (const userMessage of userMessages) {
    conversationHistory.push({
      role: 'user',
      content: userMessage,
    });
    
    const result = await generateText({
      model: qwen(QwenModels.QWEN3_CODER_32B),
      system: 'You are a pair programming assistant. Help build code incrementally based on user requests.',
      messages: conversationHistory,
    });
    
    conversationHistory.push({
      role: 'assistant',
      content: result.text,
    });
    
    console.log(`User: ${userMessage}`);
    console.log(`Assistant: ${result.text}\n`);
  }
  
  return conversationHistory;
}

// Main function to run examples
async function main() {
  console.log('Running Qwen3 Coder examples...\n');
  
  try {
    // Example 1
    console.log('1. Generating code...');
    const code = await generateCode();
    console.log(code, '\n');
    
    // Example 2
    console.log('2. Explaining code with streaming...');
    await explainCodeWithStreaming('const factorial = (n) => n <= 1 ? 1 : n * factorial(n - 1);');
    console.log('\n');
    
    // Add more example calls as needed
    
  } catch (error) {
    console.error('Error running examples:', error);
  }
}

// Uncomment to run examples
main();

