# Quick Start Guide - Qwen3 Coder Provider

Get started with the Qwen3 Coder provider in 5 minutes!

## Prerequisites

- Node.js >= 18
- pnpm >= 9
- Alibaba Cloud DashScope API key

## Step 1: Install Dependencies

```bash
cd packages/code-agent
pnpm install
```

## Step 2: Set Up API Key

Get your API key from [Alibaba Cloud DashScope](https://dashscope.aliyuncs.com/) and set it:

```bash
export DASHSCOPE_API_KEY="your-api-key-here"
```

## Step 3: Basic Usage

Create a new file `test.ts`:

```typescript
import { generateText } from 'ai';
import { createQwen, QwenModels } from './src/providers/qwen';

async function main() {
  // Initialize the provider
  const qwen = createQwen(process.env.DASHSCOPE_API_KEY!);
  
  // Generate code
  const result = await generateText({
    model: qwen(QwenModels.QWEN3_CODER_32B),
    prompt: 'Write a TypeScript function to check if a string is a palindrome',
  });
  
  console.log(result.text);
}

main().catch(console.error);
```

## Step 4: Run Your Code

```bash
# Using ts-node
npx ts-node test.ts

# Or build and run
pnpm build
node dist/test.js
```

## Common Use Cases

### Code Generation

```typescript
const result = await generateText({
  model: qwen(QwenModels.QWEN3_CODER_32B),
  prompt: 'Create a React component for a todo list',
});
```

### Code Review

```typescript
const result = await generateText({
  model: qwen(QwenModels.QWEN3_CODER_32B),
  system: 'You are a code reviewer',
  prompt: `Review this code: ${yourCode}`,
});
```

### Streaming Responses

```typescript
const result = streamText({
  model: qwen(QwenModels.QWEN3_CODER_7B),
  prompt: 'Explain async/await in JavaScript',
});

for await (const chunk of result.textStream) {
  process.stdout.write(chunk);
}
```

## Available Models

| Model | ID | Best For |
|-------|-----|----------|
| Qwen3 Coder 32B | `QWEN3_CODER_32B` | Complex code generation |
| Qwen3 Coder 7B | `QWEN3_CODER_7B` | Fast responses, simpler tasks |

## Tips

1. **Use Qwen3 Coder 32B** for complex code generation, refactoring, and detailed explanations
2. **Use Qwen3 Coder 7B** for quick responses, simple tasks, and when speed matters
3. **Lower temperature (0.3-0.5)** for more deterministic code generation
4. **Higher temperature (0.7-0.9)** for more creative solutions

## Troubleshooting

### API Key Error
```
Error: API key is required
```
**Solution:** Make sure `DASHSCOPE_API_KEY` environment variable is set.

### Rate Limiting
```
Error: 429 Too Many Requests
```
**Solution:** Implement retry logic or reduce request frequency.

### Model Not Found
```
Error: Model not found
```
**Solution:** Check that you're using the correct model ID from `QwenModels`.

## Next Steps

- Check out `src/examples/basic-usage.ts` for more examples
- Read the full `README.md` for detailed documentation
- Explore [Vercel AI SDK docs](https://sdk.vercel.ai/docs) for advanced features

## Support

For issues specific to:
- **This provider**: Open an issue in the repository
- **DashScope API**: Check [Alibaba Cloud documentation](https://help.aliyun.com/zh/dashscope/)
- **Vercel AI SDK**: Visit [Vercel AI SDK GitHub](https://github.com/vercel/ai)

