import {
    generateText,
    streamText,
    type ModelMessage,
    type Tool as AITool,
    tool,
    wrapLanguageModel,
    type StreamTextResult,
    stepCountIs,
    jsonSchema,
} from "ai";
import { mergeDeep, pipe } from "remeda";
import z from "zod";
import { $, fileURLToPath } from "bun";
import { MessageV2 } from "./message-v2";
import { Session } from ".";
import { Identifier } from "../id/id";
import { SessionRevert } from "./revert";
import { Log } from "../utils/log";
import { ReadTool } from "../tools/read";
import { ListTool } from "../tools/ls";
import { FileTime } from "../file/time";
import { SessionLock } from "./lock";
import { Instance } from "../project/instance";
import { Agent } from "../agent/agent";
import { Bus } from "../bus";
import { SystemPrompt } from "./system";
import { Permission } from "../permission";
import { Snapshot } from "../snapshot";
import { SessionSummary } from "./summary";
import { qwen, QwenModels } from "../providers/qwen";
import { ToolRegistry } from "../tools/registry";
import { Wildcard } from "../utils/wildcard";
import { SessionCompaction } from "./compaction";
import PROMPT_PLAN from "./prompt/plan.md"
import BUILD_SWITCH from "./prompt/build-switch.md"
import { defer } from "../utils/defer";
import { SessionRetry } from "./retry";
import { Config } from "../config/config";

export namespace SessionPrompt {
    export const OUTPUT_TOKEN_MAX = 32_000
    const MAX_RETRIES = 10;
    const DOOM_LOOP_THRESHOLD = 3;
    const log = Log.create({ service: "session.prompt" });

    export const Event = {
        Idle: Bus.event(
            "session.idle",
            z.object({
                sessionID: z.string()
            })
        )
    }

    const state = Instance.state(
        () => {
            const queued = new Map<
                string,
                {
                    messageID: string
                    callback: (input: MessageV2.WithParts) => void
                }[]
            >()
            const pending = new Set<Promise<void>>()

            const track = (promise: Promise<void>) => {
                pending.add(promise)
                promise.finally(() => pending.delete(promise))
            }

            return {
                queued,
                pending,
                track,
            }
        },
        async (current) => {
            current.queued.clear()
            await Promise.allSettled([...current.pending])
        },
    );

    export const PromptInput = z.object({
        sessionID: Identifier.schema("session"),
        messageID: Identifier.schema("message").optional(),
        model: z
            .object({
                providerID: z.string(),
                modelID: z.string(),
            })
            .optional(),
        agent: z.string().optional(),
        noReply: z.boolean().optional(),
        system: z.string().optional(),
        tools: z.record(z.string(), z.boolean()).optional(),
        parts: z.array(
            z.discriminatedUnion("type", [
                MessageV2.TextPart.omit({
                    messageID: true,
                    sessionID: true,
                })
                    .partial({
                        id: true,
                    })
                    .meta({
                        ref: "TextPartInput",
                    }),
                MessageV2.FilePart.omit({
                    messageID: true,
                    sessionID: true,
                })
                    .partial({
                        id: true,
                    })
                    .meta({
                        ref: "FilePartInput",
                    }),
                MessageV2.AgentPart.omit({
                    messageID: true,
                    sessionID: true,
                })
                    .partial({
                        id: true,
                    })
                    .meta({
                        ref: "AgentPartInput",
                    }),
            ]),
        ),
    });
    export type PromptInput = z.infer<typeof PromptInput>;

    async function createUserMessage(input: PromptInput) {
        const info: MessageV2.Info = {
            id: input.messageID ?? Identifier.ascending("message"),
            role: "user",
            sessionID: input.sessionID,
            time: {
                created: Date.now(),
            },
        }

        const parts = await Promise.all(
            input.parts.map(async (part): Promise<MessageV2.Part[]> => {
                if (part.type === "file") {
                    const url = new URL(part.url)
                    switch (url.protocol) {
                        case "data:":
                            if (part.mime === "text/plain") {
                                return [
                                    {
                                        id: Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                        type: "text",
                                        synthetic: true,
                                        text: `Called the Read tool with the following input: ${JSON.stringify({ filePath: part.filename })}`,
                                    },
                                    {
                                        id: Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                        type: "text",
                                        synthetic: true,
                                        text: Buffer.from(part.url, "base64url").toString(),
                                    },
                                    {
                                        ...part,
                                        id: part.id ?? Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                    },
                                ]
                            }
                            break
                        case "file:":
                            log.info("file", { mime: part.mime })
                            // have to normalize, symbol search returns absolute paths
                            // Decode the pathname since URL constructor doesn't automatically decode it
                            const filepath = fileURLToPath(part.url)
                            const stat = await Bun.file(filepath).stat()

                            if (stat.isDirectory()) {
                                part.mime = "application/x-directory"
                            }

                            if (part.mime === "text/plain") {
                                let offset: number | undefined = undefined
                                let limit: number | undefined = undefined
                                const range = {
                                    start: url.searchParams.get("start"),
                                    end: url.searchParams.get("end"),
                                }
                                if (range.start != null) {
                                    let start = parseInt(range.start)
                                    let end = range.end ? parseInt(range.end) : undefined
                                    // some LSP servers (eg, gopls) don't give full range in
                                    // workspace/symbol searches, so we'll try to find the
                                    // symbol in the document to get the full range
                                    offset = Math.max(start - 1, 0)
                                    if (end) {
                                        limit = end - offset
                                    }
                                }
                                const args = { filePath: filepath, offset, limit }
                                const result = await ReadTool.init().then((t) =>
                                    t.execute(args, {
                                        sessionID: input.sessionID,
                                        abort: new AbortController().signal,
                                        agent: input.agent!,
                                        messageID: info.id,
                                        extra: { bypassCwdCheck: true },
                                        metadata: async () => { },
                                    }),
                                )
                                return [
                                    {
                                        id: Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                        type: "text",
                                        synthetic: true,
                                        text: `Called the Read tool with the following input: ${JSON.stringify(args)}`,
                                    },
                                    {
                                        id: Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                        type: "text",
                                        synthetic: true,
                                        text: result.output,
                                    },
                                    {
                                        ...part,
                                        id: part.id ?? Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                    },
                                ]
                            }

                            if (part.mime === "application/x-directory") {
                                const args = { path: filepath }
                                const result = await ListTool.init().then((t) =>
                                    t.execute(args, {
                                        sessionID: input.sessionID,
                                        abort: new AbortController().signal,
                                        agent: input.agent!,
                                        messageID: info.id,
                                        extra: { bypassCwdCheck: true },
                                        metadata: async () => { },
                                    }),
                                )
                                return [
                                    {
                                        id: Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                        type: "text",
                                        synthetic: true,
                                        text: `Called the list tool with the following input: ${JSON.stringify(args)}`,
                                    },
                                    {
                                        id: Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                        type: "text",
                                        synthetic: true,
                                        text: result.output,
                                    },
                                    {
                                        ...part,
                                        id: part.id ?? Identifier.ascending("part"),
                                        messageID: info.id,
                                        sessionID: input.sessionID,
                                    },
                                ]
                            }

                            const file = Bun.file(filepath)
                            FileTime.read(input.sessionID, filepath)
                            return [
                                {
                                    id: Identifier.ascending("part"),
                                    messageID: info.id,
                                    sessionID: input.sessionID,
                                    type: "text",
                                    text: `Called the Read tool with the following input: {\"filePath\":\"${filepath}\"}`,
                                    synthetic: true,
                                },
                                {
                                    id: part.id ?? Identifier.ascending("part"),
                                    messageID: info.id,
                                    sessionID: input.sessionID,
                                    type: "file",
                                    url:
                                        `data:${part.mime};base64,` +
                                        Buffer.from(await file.bytes()).toString("base64"),
                                    mime: part.mime,
                                    filename: part.filename!,
                                    source: part.source,
                                },
                            ]
                    }
                }

                if (part.type === "agent") {
                    return [
                        {
                            id: Identifier.ascending("part"),
                            ...part,
                            messageID: info.id,
                            sessionID: input.sessionID,
                        },
                        {
                            id: Identifier.ascending("part"),
                            messageID: info.id,
                            sessionID: input.sessionID,
                            type: "text",
                            synthetic: true,
                            text:
                                "Use the above message and context to generate a prompt and call the task tool with subagent: " +
                                part.name,
                        },
                    ]
                }

                return [
                    {
                        id: Identifier.ascending("part"),
                        ...part,
                        messageID: info.id,
                        sessionID: input.sessionID,
                    },
                ]
            }),
        ).then((x) => x.flat())

        await Session.updateMessage(info)
        for (const part of parts) {
            await Session.updatePart(part)
        }

        return {
            info,
            parts,
        }
    };

    function isBusy(sessionID: string) {
        return SessionLock.isLocked(sessionID)
    };

    function lock(sessionID: string) {
        const handle = SessionLock.acquire({
            sessionID,
        })
        log.info("locking", { sessionID })
        return {
            signal: handle.signal,
            abort: handle.abort,
            async [Symbol.dispose]() {
                handle[Symbol.dispose]()
                log.info("unlocking", { sessionID })

                const session = await Session.get(sessionID)
                if (session.parentID) return

                Bus.publish(Event.Idle, {
                    sessionID,
                })
            },
        }
    }

    async function ensureTitle(input: {
        session: Session.Info
        message: MessageV2.WithParts
        history: MessageV2.WithParts[]
        providerID: string
        modelID: string
    }) {
        if (input.session.parentID) return
        if (!Session.isDefaultTitle(input.session.title)) return
        const isFirst =
            input.history.filter(
                (m) => m.info.role === "user" && !m.parts.every((p) => "synthetic" in p && p.synthetic),
            ).length === 1
        if (!isFirst) return
        const small = qwen(QwenModels.QWEN3_CODER_32B);
        await generateText({
            messages: [
                ...SystemPrompt.title(small.provider).map(
                    (x): ModelMessage => ({
                        role: "system",
                        content: x,
                    }),
                ),
                {
                    role: "user" as const,
                    content: `
                  The following is the text to summarize:
                `,
                },
                ...MessageV2.toModelMessage([
                    {
                        info: {
                            id: Identifier.ascending("message"),
                            role: "user",
                            sessionID: input.session.id,
                            time: {
                                created: Date.now(),
                            },
                        },
                        parts: input.message.parts,
                    },
                ]),
            ],
            model: small,
        })
            .then((result) => {
                if (result.text)
                    return Session.update(input.session.id, (draft) => {
                        const cleaned = result.text
                            .replace(/<think>[\s\S]*?<\/think>\s*/g, "")
                            .split("\n")
                            .map((line) => line.trim())
                            .find((line) => line.length > 0)
                        if (!cleaned) return

                        const title = cleaned.length > 100 ? cleaned.substring(0, 97) + "..." : cleaned
                        draft.title = title
                    })
            })
            .catch((error) => {
                log.error("failed to generate title", { error, model: small.modelId })
            })
    }

    async function resolveSystemPrompt(input: {
        system?: string
        agent: Agent.Info
        providerID: string
        modelID: string
    }) {
        let system: any[] = SystemPrompt.header(input.providerID)
        system.push(
            ...(() => {
                if (input.system) return [input.system]
                if (input.agent.prompt) return [input.agent.prompt]
                return SystemPrompt.provider(input.modelID)
            })(),
        )
        system.push(...(await SystemPrompt.environment()))
        system.push(...(await SystemPrompt.custom()))
        // max 2 system prompt messages for caching purposes
        const [first, ...rest] = system
        system = [first, rest.join("\n")]
        return system
    }

    export type Processor = Awaited<ReturnType<typeof createProcessor>>
    async function createProcessor(input: {
        sessionID: string
        providerID: string
        model: any
        system: any[]
        agent: string
        abort: AbortSignal
    }) {
        const toolcalls: Record<string, MessageV2.ToolPart> = {}
        let snapshot: string | undefined
        let blocked = false

        async function createMessage(parentID: string) {
            const msg: MessageV2.Info = {
                id: Identifier.ascending("message"),
                parentID,
                role: "assistant",
                system: input.system,
                mode: input.agent,
                path: {
                    cwd: Instance.directory,
                    root: Instance.worktree,
                },
                cost: 0,
                tokens: {
                    input: 0,
                    output: 0,
                    reasoning: 0,
                    cache: { read: 0, write: 0 },
                },
                modelID: input.model.modelId,
                providerID: input.providerID,
                time: {
                    created: Date.now(),
                },
                sessionID: input.sessionID,
            }
            await Session.updateMessage(msg)
            return msg
        }

        let assistantMsg: MessageV2.Assistant | undefined

        const result = {
            async end() {
                if (assistantMsg) {
                    assistantMsg.time.completed = Date.now()
                    await Session.updateMessage(assistantMsg)
                    assistantMsg = undefined
                }
            },
            async next(parentID: string) {
                if (assistantMsg) {
                    throw new Error("end previous assistant message first")
                }
                assistantMsg = await createMessage(parentID)
                return assistantMsg
            },
            get message() {
                if (!assistantMsg) throw new Error("call next() first before accessing message")
                return assistantMsg
            },
            partFromToolCall(toolCallID: string) {
                return toolcalls[toolCallID]
            },
            async process(
                stream: StreamTextResult<Record<string, AITool>, never>,
                retries: { count: number; max: number },
            ) {
                log.info("process")
                if (!assistantMsg) throw new Error("call next() first before processing")
                let shouldRetry = false
                try {
                    let currentText: MessageV2.TextPart | undefined
                    let reasoningMap: Record<string, MessageV2.ReasoningPart> = {}

                    for await (const value of stream.fullStream) {
                        input.abort.throwIfAborted()
                        log.info("part", {
                            type: value.type,
                        })
                        switch (value.type) {
                            case "start":
                                break

                            case "reasoning-start":
                                if (value.id in reasoningMap) {
                                    continue
                                }
                                reasoningMap[value.id] = {
                                    id: Identifier.ascending("part"),
                                    messageID: assistantMsg.id,
                                    sessionID: assistantMsg.sessionID,
                                    type: "reasoning",
                                    text: "",
                                    time: {
                                        start: Date.now(),
                                    },
                                    metadata: value.providerMetadata,
                                }
                                break

                            case "reasoning-delta":
                                if (value.id in reasoningMap) {
                                    const part = reasoningMap[value.id]
                                    part.text += value.text
                                    if (value.providerMetadata) part.metadata = value.providerMetadata
                                    if (part.text) await Session.updatePart({ part, delta: value.text })
                                }
                                break

                            case "reasoning-end":
                                if (value.id in reasoningMap) {
                                    const part = reasoningMap[value.id]
                                    part.text = part.text.trimEnd()

                                    part.time = {
                                        ...part.time,
                                        end: Date.now(),
                                    }
                                    if (value.providerMetadata) part.metadata = value.providerMetadata
                                    await Session.updatePart(part)
                                    delete reasoningMap[value.id]
                                }
                                break

                            case "tool-input-start":
                                const part = await Session.updatePart({
                                    id: toolcalls[value.id]?.id ?? Identifier.ascending("part"),
                                    messageID: assistantMsg.id,
                                    sessionID: assistantMsg.sessionID,
                                    type: "tool",
                                    tool: value.toolName,
                                    callID: value.id,
                                    state: {
                                        status: "pending",
                                        input: {},
                                        raw: "",
                                    },
                                })
                                toolcalls[value.id] = part as MessageV2.ToolPart
                                break

                            case "tool-input-delta":
                                break

                            case "tool-input-end":
                                break

                            case "tool-call": {
                                const match = toolcalls[value.toolCallId]
                                if (match) {
                                    const part = await Session.updatePart({
                                        ...match,
                                        tool: value.toolName,
                                        state: {
                                            status: "running",
                                            input: value.input,
                                            time: {
                                                start: Date.now(),
                                            },
                                        },
                                        metadata: value.providerMetadata,
                                    })
                                    toolcalls[value.toolCallId] = part as MessageV2.ToolPart

                                    const parts = await Session.getParts(assistantMsg.id)
                                    const lastThree = parts.slice(-DOOM_LOOP_THRESHOLD)
                                    if (
                                        lastThree.length === DOOM_LOOP_THRESHOLD &&
                                        lastThree.every(
                                            (p) =>
                                                p.type === "tool" &&
                                                p.tool === value.toolName &&
                                                p.state.status !== "pending" &&
                                                JSON.stringify(p.state.input) === JSON.stringify(value.input),
                                        )
                                    ) {
                                        await Permission.ask({
                                            type: "doom-loop",
                                            pattern: value.toolName,
                                            sessionID: assistantMsg.sessionID,
                                            messageID: assistantMsg.id,
                                            callID: value.toolCallId,
                                            title: `Possible doom loop: "${value.toolName}" called ${DOOM_LOOP_THRESHOLD} times with identical arguments`,
                                            metadata: {
                                                tool: value.toolName,
                                                input: value.input,
                                            },
                                        })
                                    }
                                }
                                break
                            }
                            case "tool-result": {
                                const match = toolcalls[value.toolCallId]
                                if (match && match.state.status === "running") {
                                    await Session.updatePart({
                                        ...match,
                                        state: {
                                            status: "completed",
                                            input: value.input,
                                            output: value.output.output,
                                            metadata: value.output.metadata,
                                            title: value.output.title,
                                            time: {
                                                start: match.state.time.start,
                                                end: Date.now(),
                                            },
                                            attachments: value.output.attachments,
                                        },
                                    })

                                    delete toolcalls[value.toolCallId]
                                }
                                break
                            }

                            case "tool-error": {
                                const match = toolcalls[value.toolCallId]
                                if (match && match.state.status === "running") {
                                    await Session.updatePart({
                                        ...match,
                                        state: {
                                            status: "error",
                                            input: value.input,
                                            error: (value.error as any).toString(),
                                            metadata:
                                                value.error instanceof Permission.RejectedError
                                                    ? (value.error as Permission.RejectedError).metadata
                                                    : undefined,
                                            time: {
                                                start: match.state.time.start,
                                                end: Date.now(),
                                            },
                                        },
                                    })

                                    if (value.error instanceof Permission.RejectedError) {
                                        blocked = true
                                    }
                                    delete toolcalls[value.toolCallId]
                                }
                                break
                            }
                            case "error":
                                throw value.error

                            case "start-step":
                                snapshot = await Snapshot.track()
                                await Session.updatePart({
                                    id: Identifier.ascending("part"),
                                    messageID: assistantMsg.id,
                                    sessionID: assistantMsg.sessionID,
                                    snapshot,
                                    type: "step-start",
                                })
                                break

                            case "finish-step":
                                const usage = Session.getUsage({
                                    model: input.model,
                                    usage: value.usage,
                                    metadata: value.providerMetadata,
                                })
                                assistantMsg.cost += usage.cost
                                assistantMsg.tokens = usage.tokens
                                await Session.updatePart({
                                    id: Identifier.ascending("part"),
                                    reason: value.finishReason,
                                    snapshot: await Snapshot.track(),
                                    messageID: assistantMsg.id,
                                    sessionID: assistantMsg.sessionID,
                                    type: "step-finish",
                                    tokens: usage.tokens,
                                    cost: usage.cost,
                                })
                                await Session.updateMessage(assistantMsg)
                                if (snapshot) {
                                    const patch = await Snapshot.patch(snapshot)
                                    if (patch.files.length) {
                                        await Session.updatePart({
                                            id: Identifier.ascending("part"),
                                            messageID: assistantMsg.id,
                                            sessionID: assistantMsg.sessionID,
                                            type: "patch",
                                            hash: patch.hash,
                                            files: patch.files,
                                        })
                                    }
                                    snapshot = undefined
                                }
                                SessionSummary.summarize({
                                    sessionID: input.sessionID,
                                    messageID: assistantMsg.parentID,
                                })
                                break

                            case "text-start":
                                currentText = {
                                    id: Identifier.ascending("part"),
                                    messageID: assistantMsg.id,
                                    sessionID: assistantMsg.sessionID,
                                    type: "text",
                                    text: "",
                                    time: {
                                        start: Date.now(),
                                    },
                                    metadata: value.providerMetadata,
                                }
                                break

                            case "text-delta":
                                if (currentText) {
                                    currentText.text += value.text
                                    if (value.providerMetadata) currentText.metadata = value.providerMetadata
                                    if (currentText.text)
                                        await Session.updatePart({
                                            part: currentText,
                                            delta: value.text,
                                        })
                                }
                                break

                            case "text-end":
                                if (currentText) {
                                    currentText.text = currentText.text.trimEnd()
                                    currentText.time = {
                                        start: Date.now(),
                                        end: Date.now(),
                                    }
                                    if (value.providerMetadata) currentText.metadata = value.providerMetadata
                                    await Session.updatePart(currentText)
                                }
                                currentText = undefined
                                break

                            case "finish":
                                assistantMsg.time.completed = Date.now()
                                await Session.updateMessage(assistantMsg)
                                break

                            default:
                                log.info("unhandled", {
                                    ...value,
                                })
                                continue
                        }
                    }
                } catch (e) {
                    log.error("process", {
                        error: e,
                    })
                    const error = MessageV2.fromError(e, { providerID: input.providerID })
                    if (
                        retries.count < retries.max &&
                        MessageV2.APIError.isInstance(error) &&
                        error.data.isRetryable
                    ) {
                        shouldRetry = true
                        await Session.updatePart({
                            id: Identifier.ascending("part"),
                            messageID: assistantMsg.id,
                            sessionID: assistantMsg.sessionID,
                            type: "retry",
                            attempt: retries.count + 1,
                            time: {
                                created: Date.now(),
                            },
                            error,
                        })
                    } else {
                        assistantMsg.error = error
                        Bus.publish(Session.Event.Error, {
                            sessionID: assistantMsg.sessionID,
                            error: assistantMsg.error,
                        })
                    }
                }
                const p = await Session.getParts(assistantMsg.id)
                for (const part of p) {
                    if (
                        part.type === "tool" &&
                        part.state.status !== "completed" &&
                        part.state.status !== "error"
                    ) {
                        await Session.updatePart({
                            ...part,
                            state: {
                                ...part.state,
                                status: "error",
                                error: "Tool execution aborted",
                                time: {
                                    start: Date.now(),
                                    end: Date.now(),
                                },
                            },
                        })
                    }
                }
                if (!shouldRetry) {
                    assistantMsg.time.completed = Date.now()
                }
                await Session.updateMessage(assistantMsg)
                return { info: assistantMsg, parts: p, blocked, shouldRetry }
            },
        }
        return result
    }

    async function resolveTools(input: {
        agent: Agent.Info
        sessionID: string
        modelID: string
        providerID: string
        tools?: Record<string, boolean>
        processor: Processor
    }) {
        const tools: Record<string, AITool> = {}
        const enabledTools = pipe(
            input.agent.tools,
            mergeDeep(await ToolRegistry.enabled(input.providerID, input.modelID, input.agent)),
            mergeDeep(input.tools ?? {}),
        )
        for (const item of await ToolRegistry.tools(input.providerID, input.modelID)) {
            if (Wildcard.all(item.id, enabledTools) === false) continue
            const schema = z.toJSONSchema(item.parameters);
            tools[item.id] = tool({
                id: item.id as any,
                description: item.description,
                inputSchema: jsonSchema(schema as any),
                async execute(args, options) {
                    const result = await item.execute(args, {
                        sessionID: input.sessionID,
                        abort: options.abortSignal!,
                        messageID: input.processor.message.id,
                        callID: options.toolCallId,
                        extra: {
                            modelID: input.modelID,
                            providerID: input.providerID,
                        },
                        agent: input.agent.name,
                        metadata: async (val) => {
                            const match = input.processor.partFromToolCall(options.toolCallId)
                            if (match && match.state.status === "running") {
                                await Session.updatePart({
                                    ...match,
                                    state: {
                                        title: val.title,
                                        metadata: val.metadata,
                                        status: "running",
                                        input: args,
                                        time: {
                                            start: Date.now(),
                                        },
                                    },
                                })
                            }
                        },
                    })
                    return result
                },
                toModelOutput(result) {
                    return {
                        type: "text",
                        value: result.output,
                    }
                },
            })
        }

        return tools
    }

    async function getMessages(input: {
        sessionID: string
        model: any
        providerID: string
        signal: AbortSignal
    }) {
        let msgs = await Session.messages(input.sessionID).then(MessageV2.filterCompacted)
        const lastAssistant = msgs.findLast((msg) => msg.info.role === "assistant")
        if (
            lastAssistant?.info.role === "assistant" &&
            SessionCompaction.isOverflow({
                tokens: lastAssistant.info.tokens,
                model: input.model,
            })
        ) {
            const summaryMsg = await SessionCompaction.run({
                sessionID: input.sessionID,
                providerID: input.providerID,
                modelID: input.model.id,
                signal: input.signal,
            })
            const resumeMsgID = Identifier.ascending("message")
            const resumeMsg = {
                info: await Session.updateMessage({
                    id: resumeMsgID,
                    role: "user",
                    sessionID: input.sessionID,
                    time: {
                        created: Date.now(),
                    },
                }),
                parts: [
                    await Session.updatePart({
                        type: "text",
                        sessionID: input.sessionID,
                        messageID: resumeMsgID,
                        id: Identifier.ascending("part"),
                        text: "Use the above summary generated from your last session to resume from where you left off.",
                        time: {
                            start: Date.now(),
                            end: Date.now(),
                        },
                        synthetic: true,
                    }),
                ],
            }
            msgs = [summaryMsg, resumeMsg]
        }
        return msgs
    }

    function insertReminders(input: { messages: MessageV2.WithParts[]; agent: Agent.Info }) {
        const userMessage = input.messages.findLast((msg) => msg.info.role === "user")
        if (!userMessage) return input.messages
        if (input.agent.name === "plan") {
            userMessage.parts.push({
                id: Identifier.ascending("part"),
                messageID: userMessage.info.id,
                sessionID: userMessage.info.sessionID,
                type: "text",
                text: PROMPT_PLAN,
                synthetic: true,
            })
        }
        const wasPlan = input.messages.some(
            (msg) => msg.info.role === "assistant" && msg.info.mode === "plan",
        )
        if (wasPlan && input.agent.name === "build") {
            userMessage.parts.push({
                id: Identifier.ascending("part"),
                messageID: userMessage.info.id,
                sessionID: userMessage.info.sessionID,
                type: "text",
                text: BUILD_SWITCH,
                synthetic: true,
            })
        }
        return input.messages
    }

    export async function prompt(input: PromptInput): Promise<MessageV2.WithParts> {
        const l = log.clone().tag("session", input.sessionID)
        l.info("prompt")

        const session = await Session.get(input.sessionID)
        await SessionRevert.cleanup(session)

        const userMsg = await createUserMessage(input)
        await Session.touch(input.sessionID)

        // Early return for context-only messages (no AI inference)
        if (input.noReply) {
            return userMsg
        }

        if (isBusy(input.sessionID)) {
            return new Promise((resolve) => {
                const queue = state().queued.get(input.sessionID) ?? []
                queue.push({
                    messageID: userMsg.info.id,
                    callback: resolve,
                })
                state().queued.set(input.sessionID, queue)
            })
        }
        const agent = await Agent.get(input.agent ?? "build")
        const model = qwen(QwenModels.QWEN3_CODER_32B);

        using abort = lock(input.sessionID)

        const system = await resolveSystemPrompt({
            providerID: model.provider,
            modelID: model.modelId,
            agent,
            system: input.system,
        })

        const processor = await createProcessor({
            sessionID: input.sessionID,
            model: model,
            providerID: model.provider,
            agent: agent.name,
            system,
            abort: abort.signal,
        })

        const tools = await resolveTools({
            agent,
            sessionID: input.sessionID,
            modelID: model.modelId,
            providerID: model.provider,
            tools: input.tools,
            processor,
        })

        let step = 0
        while (true) {
            const msgs: MessageV2.WithParts[] = pipe(
                await getMessages({
                    sessionID: input.sessionID,
                    model: model,
                    providerID: model.provider,
                    signal: abort.signal,
                }),
                (messages) => insertReminders({ messages, agent }),
            )
            step++
            await processor.next(msgs.findLast((m) => m.info.role === "user")?.info.id!)
            if (step === 1) {
                state().track(
                    ensureTitle({
                        session,
                        history: msgs,
                        message: userMsg,
                        providerID: model.provider,
                        modelID: model.modelId,
                    }),
                )
                SessionSummary.summarize({
                    sessionID: input.sessionID,
                    messageID: userMsg.info.id,
                })
            }
            await using _ = defer(async () => {
                await processor.end()
            })
            const doStream = () =>
                streamText({
                    onError(error) {
                        log.error("stream error", {
                            error,
                        })
                    },
                    async experimental_repairToolCall(input) {
                        const lower = input.toolCall.toolName.toLowerCase()
                        if (lower !== input.toolCall.toolName && tools[lower]) {
                            log.info("repairing tool call", {
                                tool: input.toolCall.toolName,
                                repaired: lower,
                            })
                            return {
                                ...input.toolCall,
                                toolName: lower,
                            }
                        }
                        return {
                            ...input.toolCall,
                            input: JSON.stringify({
                                tool: input.toolCall.toolName,
                                error: input.error.message,
                            }),
                            toolName: "invalid",
                        }
                    },
                    // set to 0, we handle loop
                    maxRetries: 0,
                    activeTools: Object.keys(tools).filter((x) => x !== "invalid"),
                    abortSignal: abort.signal,
                    stopWhen: stepCountIs(1),
                    messages: [
                        ...system.map(
                            (x): ModelMessage => ({
                                role: "system",
                                content: x,
                            }),
                        ),
                        ...MessageV2.toModelMessage(
                            msgs.filter((m) => {
                                if (m.info.role !== "assistant" || m.info.error === undefined) {
                                    return true
                                }
                                if (
                                    MessageV2.AbortedError.isInstance(m.info.error) &&
                                    m.parts.some((part) => part.type !== "step-start" && part.type !== "reasoning")
                                ) {
                                    return true
                                }

                                return false
                            }),
                        ),
                    ],
                    tools: tools,
                    model: wrapLanguageModel({
                        model: model,
                        middleware: [
                            {
                                async transformParams(args) {
                                    if (args.type === "stream") {
                                        args.params.prompt = args.params.prompt;
                                    }
                                    return args.params
                                },
                            },
                        ],
                    }),
                })

            let stream = doStream()
            const cfg = await Config.get()
            const maxRetries = cfg.experimental?.chatMaxRetries ?? MAX_RETRIES
            let result = await processor.process(stream, {
                count: 0,
                max: maxRetries,
            })
            if (result.shouldRetry) {
                for (let retry = 1; retry < maxRetries; retry++) {
                    const lastRetryPart = result.parts.findLast((p) => p.type === "retry")

                    if (lastRetryPart) {
                        const delayMs = SessionRetry.getRetryDelayInMs(lastRetryPart.error, retry)

                        log.info("retrying with backoff", {
                            attempt: retry,
                            delayMs,
                        })

                        const stop = await SessionRetry.sleep(delayMs, abort.signal)
                            .then(() => false)
                            .catch((error) => {
                                let err = error
                                if (error instanceof DOMException && error.name === "AbortError") {
                                    err = new MessageV2.AbortedError(
                                        { message: error.message },
                                        {
                                            cause: error,
                                        },
                                    ).toObject()
                                }
                                result.info.error = err
                                Bus.publish(Session.Event.Error, {
                                    sessionID: result.info.sessionID,
                                    error: result.info.error,
                                })
                                return true
                            })

                        if (stop) break
                    }

                    stream = doStream()
                    result = await processor.process(stream, {
                        count: retry,
                        max: maxRetries,
                    })
                    if (!result.shouldRetry) {
                        break
                    }
                }
            }
            await processor.end()

            const queued = state().queued.get(input.sessionID) ?? []

            if (!result.blocked && !result.info.error) {
                if ((await stream.finishReason) === "tool-calls") {
                    continue
                }

                const unprocessed = queued.filter((x) => x.messageID > result.info.id)
                if (unprocessed.length) {
                    continue
                }
            }
            for (const item of queued) {
                item.callback(result)
            }
            state().queued.delete(input.sessionID)
            SessionCompaction.prune(input)
            return result
        }
    }
}