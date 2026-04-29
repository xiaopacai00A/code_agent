# Code Agent

Code Agent 是一个基于 Qwen3-Coder 大语言模型的智能代码助手，能够理解 UBML（Unified Business Modeling Language）元模型规范，自动生成和编辑低代码页面配置。

## 一、基于 VS Code 调试本项目代码

本项目提供了多种 VS Code 调试配置，您可以根据需要选择合适的调试方式。

### 调试配置说明

在项目根目录的 `.vscode/launch.json` 文件中，提供了以下调试配置：

#### 1. Debug code-agent to add button with Bun

使用 Bun 原生调试器，适合快速调试：

- **类型**: `bun`
- **程序**: `packages/code-agent/src/index.ts`
- **参数**: 包含示例命令参数
- **工作目录**: `packages/code-agent`

#### 2. Debug code-agent (Bun)

使用 Node.js 调试器配合 Bun 运行时，支持断点调试：

- **类型**: `node`
- **运行时**: `bun`
- **参数**: `--inspect-brk`（在首行暂停）
- **特点**: 支持断点、单步调试、查看变量

#### 3. Debug code-agent (Bun - Inspect)

使用 Bun 的 inspect 模式，不暂停在首行：

- **类型**: `node`
- **运行时**: `bun`
- **参数**: `--inspect`
- **特点**: 立即开始执行，适合调试特定断点

#### 4. Debug code-agent (Node.js + tsx)

使用 Node.js 配合 tsx 加载器运行 TypeScript：

- **类型**: `node`
- **运行时**: `node`
- **加载器**: `tsx/esm`
- **特点**: 适合在 Node.js 环境中调试

#### 5. Debug code-agent (Built)

调试编译后的 JavaScript 代码：

- **类型**: `node`
- **程序**: `packages/code-agent/dist/index.js`
- **特点**: 调试构建产物，需要先执行 `pnpm build`

### 调试步骤

1. **打开项目**
   ```bash
   cd /Users/sagi/source/ubml/ai-coding
   code .
   ```

2. **设置断点**
   - 在 VS Code 中打开需要调试的文件（如 `src/index.ts`、`src/agent/agent.ts` 等）
   - 在代码行号左侧点击设置断点

3. **选择调试配置**
   - 按 `F5` 或点击左侧调试面板
   - 在调试配置下拉菜单中选择合适的配置
   - 推荐使用 "Debug code-agent (Bun)" 进行常规调试

4. **开始调试**
   - 点击绿色播放按钮或按 `F5` 开始调试
   - 程序会在断点处暂停
   - 使用调试工具栏进行单步执行、继续执行等操作

5. **查看变量和调用栈**
   - 在左侧调试面板查看变量值
   - 查看调用栈了解代码执行路径
   - 在调试控制台执行表达式

### 调试技巧

- **修改调试参数**: 在 `launch.json` 中修改 `args` 数组可以改变命令行参数
- **环境变量**: 在 `env` 对象中添加环境变量，如 `DASHSCOPE_API_KEY`
- **工作目录**: 确保 `cwd` 设置正确，通常为 `packages/code-agent`

## 二、编译本项目代码

### 前置要求

- Node.js >= 18
- pnpm >= 9
- Bun (推荐最新版本)

### 编译步骤

1. **安装依赖**
   ```bash
   # 在项目根目录
   pnpm install
   ```

2. **进入 code-agent 目录**
   ```bash
   cd packages/code-agent
   ```

3. **执行编译**
   ```bash
   pnpm build
   ```

   或者直接使用 Bun 运行构建脚本：
   ```bash
   bun run ./script/build.ts
   ```

### 编译说明

编译过程会：

1. **清理旧文件**: 删除 `dist` 目录
2. **构建二进制**: 使用 `Bun.build` 将 TypeScript 代码编译为可执行文件
3. **生成产物**: 在 `bin/` 目录生成 `code-agent` 可执行文件

构建配置位于 `script/build.ts`，主要特点：

- **目标平台**: 默认构建 `darwin-arm64`（macOS Apple Silicon）
- **源码映射**: 生成外部 source map 文件，便于调试
- **条件编译**: 使用 `browser` 条件，确保浏览器兼容性
- **入口文件**: `src/index.ts`

### 编译选项

可以通过修改 `script/build.ts` 中的 `allTargets` 数组来构建其他平台：

```typescript
const allTargets = [
  ["darwin", "arm64"],  // macOS Apple Silicon
  ["darwin", "x64"],    // macOS Intel
  ["linux", "x64"],     // Linux x64
  ["linux", "arm64"],   // Linux ARM64
  ["windows", "x64"],   // Windows x64
]
```

使用 `--single` 标志可以只构建当前平台：

```bash
bun run ./script/build.ts --single
```

### 验证编译结果

编译完成后，可以验证生成的可执行文件：

```bash
./bin/code-agent --help
```

## 三、运行本项目代码示例程序

### 示例程序说明

项目提供了示例程序 `demos/demo01.sh`，演示如何使用 code-agent 根据 UBML Schema 定义来编辑低代码页面。

### 运行步骤

1. **进入 code-agent 目录**
   ```bash
   cd packages/code-agent
   ```

2. **配置 API 密钥**
   
   设置环境变量：
   ```bash
   export DASHSCOPE_API_KEY="your-api-key-here"
   ```
   
   或创建 `.env` 文件：
   ```env
   DASHSCOPE_API_KEY=your-api-key-here
   ```
   
   API 密钥获取地址：[阿里云 DashScope 控制台](https://dashscope.aliyuncs.com/)

3. **运行示例程序**
   
   方式一：使用示例脚本
   ```bash
   chmod +x demos/demo01.sh
   ./demos/demo01.sh
   ```
   
   方式二：直接使用 code-agent 命令
   ```bash
   # 使用源码运行
   bun run ./src/index.ts run --message="忽略上次上下文信息, 参考schemas目录下的button.schema.json, 在pages/demo-page.json文件中的基本信息下面添加一个蓝色按钮"
   
   # 或使用编译后的二进制
   ./bin/code-agent run --message="忽略上次上下文信息, 参考schemas目录下的button.schema.json, 在pages/demo-page.json文件中的基本信息下面添加一个蓝色按钮"
   ```

### 示例程序功能

示例程序会执行以下操作：

1. **读取 Schema 文件**: 读取 `schemas/button.schema.json` 了解按钮组件的 UBML 规范
2. **读取页面配置**: 读取 `pages/demo-page.json` 查看当前页面配置
3. **理解需求**: 使用 Qwen3-Coder 模型理解用户需求
4. **生成配置**: 根据 Schema 规范生成符合要求的按钮配置
5. **更新文件**: 将生成的按钮添加到页面的指定位置

### 自定义运行

您可以使用自己的消息来运行智能体：

```bash
bun run ./src/index.ts run --message="你的需求描述"
```

例如：

```bash
# 添加数据表格组件
bun run ./src/index.ts run --message="在demo-page.json中添加一个数据表格组件，包含姓名和年龄两列"

# 修改现有组件
bun run ./src/index.ts run --message="将demo-page.json中的按钮颜色改为红色"
```

### 命令选项

- `--message` 或位置参数: 要发送给智能体的消息
- `--continue` 或 `-c`: 继续上一次会话
- `--session <session-id>`: 指定会话 ID
- `--command <command>`: 执行特定命令
- `--file` 或 `-f`: 附加文件到消息
- `--model <provider/model>`: 指定使用的模型
- `--agent <agent-name>`: 指定使用的智能体
- `--format <default|json>`: 输出格式

查看完整帮助信息：

```bash
bun run ./src/index.ts run --help
```

## 四、本项目代码核心架构

### 架构概览

Code Agent 采用模块化设计，基于工具调用（Tool Calling）的智能体架构，主要包含以下核心模块：

```
packages/code-agent/
├── src/
│   ├── agent/          # 智能体核心逻辑
│   ├── providers/      # AI 模型提供者（Qwen3-Coder）
│   ├── tools/          # 工具集（文件操作、编辑、搜索等）
│   ├── session/        # 会话管理和消息处理
│   ├── cli/            # 命令行接口
│   ├── project/        # 项目管理
│   ├── config/         # 配置管理
│   ├── file/           # 文件系统操作
│   └── utils/          # 工具函数
├── schemas/            # UBML 元模型 Schema 定义
├── pages/              # 示例页面配置
└── demos/              # 示例程序
```

### 核心模块详解

#### 1. Agent 模块 (`src/agent/`)

智能体核心逻辑，负责：

- **智能体配置管理**: 定义和管理不同类型的智能体（general、build、plan 等）
- **模型调用**: 与 Qwen3-Coder 模型交互
- **工具注册**: 管理智能体可用的工具集

关键文件：
- `agent.ts`: 智能体定义和配置

#### 2. Providers 模块 (`src/providers/`)

AI 模型提供者实现：

- **Qwen Provider**: 实现阿里云 DashScope API 的 Qwen3-Coder 模型集成
- **模型抽象**: 提供统一的模型接口，支持流式和非流式调用

关键文件：
- `qwen.ts`: Qwen3-Coder 模型提供者实现

#### 3. Tools 模块 (`src/tools/`)

工具集实现，智能体可以调用的操作：

- **read**: 读取文件内容
- **write**: 写入文件
- **edit**: 编辑文件（支持字符串替换）
- **grep**: 文件内容搜索
- **glob**: 文件路径匹配
- **bash**: 执行 shell 命令
- **patch**: 应用补丁更新文件
- **todo**: 任务管理

每个工具都有对应的描述文件（`.txt`），用于生成工具提示。

#### 4. Session 模块 (`src/session/`)

会话管理和消息处理：

- **消息管理**: 管理用户消息和 AI 回复
- **会话持久化**: 保存和恢复会话状态
- **上下文管理**: 维护对话上下文
- **系统提示**: 生成系统提示词
- **消息压缩**: 压缩历史消息以节省 token

关键文件：
- `message-v2.ts`: 消息数据结构
- `prompt.ts`: 提示词生成和模型调用
- `system.ts`: 系统提示词构建

#### 5. CLI 模块 (`src/cli/`)

命令行接口：

- **命令解析**: 使用 yargs 解析命令行参数
- **命令实现**: 实现 `run` 等命令
- **用户界面**: 提供友好的命令行输出

关键文件：
- `bootstrap.ts`: CLI 初始化
- `cmd/run.ts`: run 命令实现

#### 6. Project 模块 (`src/project/`)

项目管理：

- **项目实例**: 管理项目目录和状态
- **工作区管理**: 处理工作区和项目根目录
- **状态管理**: 管理项目级状态

#### 7. Config 模块 (`src/config/`)

配置管理：

- **配置文件解析**: 解析 `.opencode` 配置文件
- **智能体配置**: 加载自定义智能体配置
- **权限配置**: 管理工具调用权限

#### 8. File 模块 (`src/file/`)

文件系统操作：

- **文件读取**: 读取文件内容，支持 diff 和 patch
- **文件监听**: 监听文件变化
- **文件时间戳**: 跟踪文件修改时间

### 数据流

```
用户输入
  ↓
CLI 解析命令
  ↓
创建/获取会话
  ↓
构建系统提示词（包含上下文文件）
  ↓
调用 AI 模型（Qwen3-Coder）
  ↓
模型返回工具调用
  ↓
执行工具（read/write/edit 等）
  ↓
工具结果返回模型
  ↓
模型生成最终回复
  ↓
更新会话状态
  ↓
输出结果
```

### 技术特点

1. **基于工具调用**: 智能体通过工具调用来操作文件系统
2. **会话管理**: 支持多会话、会话恢复、上下文保持
3. **权限控制**: 可配置的工具调用权限（allow/deny/ask）
4. **流式输出**: 支持流式响应，实时显示 AI 生成内容
5. **错误处理**: 完善的错误处理和重试机制

## 五、执行 run 命令后的工作流程

当执行 `run` 命令后，智能体会按照以下流程工作：

### 1. 初始化阶段

#### 1.1 解析命令行参数

```typescript
// src/cli/cmd/run.ts
```

- 解析用户消息（`--message` 或位置参数）
- 解析可选参数（`--continue`、`--session`、`--file` 等）
- 从标准输入读取消息（如果存在）

#### 1.2 项目初始化

```typescript
// src/cli/bootstrap.ts
await bootstrap(process.cwd(), async () => {
  // 初始化项目实例
})
```

- 检测项目根目录
- 初始化项目状态
- 加载项目配置

#### 1.3 会话管理

```typescript
// src/cli/cmd/run.ts
const session = await (async () => {
  if (args.continue) {
    // 继续上次会话
    return Session.getLast()
  }
  if (args.session) {
    // 获取指定会话
    return Session.get(args.session)
  }
  // 创建新会话
  return Session.create({ title })
})()
```

- 创建新会话或恢复已有会话
- 会话用于保存对话历史和状态

#### 1.4 智能体选择

```typescript
const agent = await (async () => {
  if (args.agent) return Agent.get(args.agent)
  const build = Agent.get("build")
  if (build) return build
  return Agent.list().then((x) => x[0])
})()
```

- 根据参数选择智能体（默认使用 "build"）
- 智能体定义了可用的工具和权限

### 2. 上下文文件读取阶段

#### 2.1 系统提示词构建

```typescript
// src/session/prompt.ts
const system = await resolveSystemPrompt({
  providerID: model.provider,
  modelID: model.modelId,
  agent,
  system: input.system,
})
```

系统提示词包含以下内容：

1. **环境信息**
   ```typescript
   // src/session/system.ts
   export async function environment()
   ```
   - 操作系统信息
   - 工作目录
   - Git 状态

2. **自定义规则文件**
   ```typescript
   // src/session/system.ts
   const LOCAL_RULE_FILES = [
     "AGENTS.md",
     "CLAUDE.md",
     "CONTEXT.md", // deprecated
   ]
   ```
   
   智能体会自动查找并读取以下文件：
   - 项目根目录的 `AGENTS.md`、`CLAUDE.md`、`CONTEXT.md`
   - 全局配置目录的规则文件
   - 配置文件中指定的 `instructions` 文件

3. **项目上下文**
   - 项目结构信息
   - 相关文件内容（如果被引用）

#### 2.2 工具注册

```typescript
// src/session/prompt.ts
const tools = await resolveTools({
  agent,
  sessionID: input.sessionID,
  modelID: model.modelId,
  providerID: model.provider,
  tools: input.tools,
  processor,
})
```

- 根据智能体配置注册可用工具
- 每个工具都有描述和参数定义
- 工具包括：read、write、edit、grep、glob、bash 等

### 3. 与大模型交互阶段

#### 3.1 消息准备

```typescript
// src/session/prompt.ts
const msgs: MessageV2.WithParts[] = await getMessages({
  sessionID: input.sessionID,
  model: model,
  providerID: model.provider,
  signal: abort.signal,
})
```

- 获取会话历史消息
- 包含用户消息和 AI 回复
- 插入提醒信息（如果需要）

#### 3.2 调用 AI 模型

```typescript
// src/session/prompt.ts
const result = streamText({
  model: qwen(QwenModels.QWEN3_CODER_32B),
  system: system,
  messages: msgs,
  tools: tools,
  // ...
})
```

- 使用 Qwen3-Coder 模型进行推理
- 支持流式输出
- 模型可以调用工具或生成文本回复

#### 3.3 工具调用处理

当模型决定调用工具时：

```typescript
// src/session/prompt.ts
async experimental_onToolCall({ toolCall }) {
  const tool = tools[toolCall.toolName]
  if (!tool) {
    // 工具不存在，尝试修复
    return experimental_repairToolCall({ toolCall })
  }
  
  // 执行工具
  const result = await tool.execute(toolCall.args, ctx)
  
  return {
    toolCallId: toolCall.toolCallId,
    result: result,
  }
}
```

### 4. 文件操作阶段

智能体通过工具调用来操作文件，主要工具包括：

#### 4.1 Read 工具

```typescript
// src/tools/read.ts
export const ReadTool = Tool.define("read", {
  async execute(params, ctx) {
    const file = Bun.file(filepath)
    const content = await file.text()
    // 返回文件内容，带行号
    return { title, output: formattedContent }
  }
})
```

- 读取指定文件内容
- 支持指定偏移量和行数限制
- 返回带行号的文件内容

#### 4.2 Write 工具

```typescript
// src/tools/write.ts
export const WriteTool = Tool.define("write", {
  async execute(params, ctx) {
    await Bun.write(filePath, params.content)
    return { title, output: "File written successfully" }
  }
})
```

- 写入新文件或覆盖现有文件
- 需要权限检查

#### 4.3 Edit 工具

```typescript
// src/tools/edit.ts
export const EditTool = Tool.define("edit", {
  async execute(params, ctx) {
    const contentOld = await file.text()
    const contentNew = replace(contentOld, params.oldString, params.newString)
    
    // 权限检查
    if (agent.permission.edit === "ask") {
      await Permission.ask({ ... })
    }
    
    await file.write(contentNew)
    return { title, output: diff }
  }
})
```

- 通过字符串替换编辑文件
- 支持 `replaceAll` 选项
- 生成 diff 显示变更
- 需要权限检查

#### 4.4 Patch 工具

```typescript
// src/tools/patch.ts
export const PatchTool = Tool.define("patch", {
  async execute(params, ctx) {
    // 应用补丁更新文件
    const result = Patch.apply(filePath, params.patch)
    return { title, output: result }
  }
})
```

- 使用补丁格式更新文件
- 支持多块更新
- 更精确的文件修改方式

#### 4.5 其他工具

- **Grep**: 搜索文件内容
- **Glob**: 匹配文件路径
- **Bash**: 执行 shell 命令
- **List**: 列出目录内容

### 5. 文件更新流程

#### 5.1 读取本地文件

智能体首先读取相关文件了解当前状态：

```typescript
// 模型调用 read 工具
read({ filePath: "pages/demo-page.json" })
read({ filePath: "schemas/button.schema.json" })
```

#### 5.2 理解需求

模型根据以下信息理解需求：
- 用户消息
- 读取的文件内容
- Schema 定义
- 系统提示词中的规则

#### 5.3 生成修改方案

模型分析后决定：
- 需要修改哪些文件
- 如何修改（使用 edit 或 patch 工具）
- 修改的具体内容

#### 5.4 执行修改

```typescript
// 模型调用 edit 工具
edit({
  filePath: "pages/demo-page.json",
  oldString: "// 基本信息部分",
  newString: "// 基本信息部分\n// 新增的蓝色按钮\n{ ... }"
})
```

#### 5.5 权限检查

如果配置了权限检查：

```typescript
// src/permission/index.ts
if (agent.permission.edit === "ask") {
  await Permission.ask({
    type: "edit",
    sessionID: ctx.sessionID,
    title: "Edit this file: " + filePath,
    metadata: { filePath, diff },
  })
  // 等待用户确认
}
```

#### 5.6 应用更改

```typescript
// src/tools/edit.ts
await file.write(contentNew)
await Bus.publish(File.Event.Edited, { file: filePath })
```

- 写入文件
- 发布文件编辑事件
- 更新文件时间戳

#### 5.7 验证和反馈

模型可能会：
- 再次读取文件验证修改
- 生成总结说明修改内容
- 提供后续建议

### 6. 会话更新阶段

#### 6.1 保存消息

```typescript
// src/session/prompt.ts
await SessionPrompt.prompt({
  sessionID: session.id,
  messageID,
  agent: agent.name,
  parts: [userMessage, ...toolCalls, ...aiReplies],
})
```

- 保存用户消息
- 保存工具调用记录
- 保存 AI 回复

#### 6.2 会话摘要

```typescript
// src/session/summary.ts
SessionSummary.summarize({
  sessionID: input.sessionID,
  messageID: userMsg.info.id,
})
```

- 生成会话摘要
- 压缩历史消息
- 优化 token 使用

### 7. 输出阶段

#### 7.1 事件订阅

```typescript
// src/cli/cmd/run.ts
Bus.subscribe(MessageV2.Event.PartUpdated, async (evt) => {
  if (part.type === "tool" && part.state.status === "completed") {
    // 显示工具调用结果
    printEvent(color, tool, title)
  }
  if (part.type === "text") {
    // 显示 AI 文本回复
    process.stdout.write(UI.markdown(text))
  }
})
```

#### 7.2 格式化输出

- 工具调用：显示工具名称和参数
- 文本回复：使用 Markdown 格式化
- 错误信息：红色高亮显示

### 完整工作流程图

```
用户执行命令
    ↓
解析参数和初始化
    ↓
创建/恢复会话
    ↓
读取上下文文件（AGENTS.md、CONTEXT.md 等）
    ↓
构建系统提示词
    ↓
注册工具（read、write、edit 等）
    ↓
调用 AI 模型（Qwen3-Coder）
    ↓
模型分析需求
    ↓
模型调用 read 工具读取相关文件
    ↓
模型理解文件内容和 Schema
    ↓
模型生成修改方案
    ↓
模型调用 edit/write/patch 工具
    ↓
权限检查（如果需要）
    ↓
应用文件修改
    ↓
模型验证修改（可选）
    ↓
生成最终回复
    ↓
保存会话状态
    ↓
输出结果给用户
```

### 关键特性

1. **上下文感知**: 自动读取项目中的规则文件和配置
2. **工具调用**: 通过工具调用来操作文件系统，而非直接生成代码
3. **权限控制**: 可配置的工具调用权限，保护重要文件
4. **会话管理**: 支持多轮对话，保持上下文
5. **错误处理**: 完善的错误处理和重试机制
6. **流式输出**: 实时显示 AI 思考和操作过程

## 总结

Code Agent 是一个功能强大的智能代码助手，通过结合 UBML Schema 知识和 Qwen3-Coder 大语言模型，能够理解低代码页面结构并自动生成和修改配置。通过模块化设计和工具调用架构，实现了灵活、可扩展的智能体系统。
