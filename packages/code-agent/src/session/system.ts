import path from "path";
import os from "os";
import PROMPT_QWEN from './prompt/qwen.md';
import PROMPT_SUMMARIZE from "./prompt/summarize.md";
import PROMPT_TITLE from "./prompt/title.md";
import { Global } from "../global";
import { Instance } from '../project/instance';
import { Ripgrep } from '../file/ripgrep';
import { FileSystem } from "../utils/file-system";
import { Config } from "../config/config";

export namespace SystemPrompt {
    export function header(provider: string) {
        return [];
    }

    export function provider(modelId: string) {
        return [PROMPT_QWEN];
    }

    export async function environment() {
        const project = Instance.project
        return [
            [
                `Here is some useful information about the environment you are running in:`,
                `<env>`,
                `  Working directory: ${Instance.directory}`,
                `  Is directory a git repo: ${project.vcs === "git" ? "yes" : "no"}`,
                `  Platform: ${process.platform}`,
                `  Today's date: ${new Date().toDateString()}`,
                `</env>`,
                `<project>`,
                `  ${project.vcs === "git"
                    ? await Ripgrep.tree({
                        cwd: Instance.directory,
                        limit: 200,
                    })
                    : ""
                }`,
                `</project>`,
            ].join("\n"),
        ]
    }

    const LOCAL_RULE_FILES = [
        "AGENTS.md",
        "CLAUDE.md",
        "CONTEXT.md", // deprecated
    ];

    const GLOBAL_RULE_FILES = [
        path.join(Global.Path.config, "AGENTS.md"),
        path.join(os.homedir(), ".claude", "CLAUDE.md"),
    ]

    export async function custom() {
        const config = await Config.get()
        const paths = new Set<string>()

        for (const localRuleFile of LOCAL_RULE_FILES) {
            const matches = await FileSystem.findUp(localRuleFile, Instance.directory, Instance.worktree)
            if (matches.length > 0) {
                matches.forEach((path) => paths.add(path))
                break
            }
        }

        for (const globalRuleFile of GLOBAL_RULE_FILES) {
            if (await Bun.file(globalRuleFile).exists()) {
                paths.add(globalRuleFile)
                break
            }
        }

        if (config.instructions) {
            for (let instruction of config.instructions) {
                if (instruction.startsWith("~/")) {
                    instruction = path.join(os.homedir(), instruction.slice(2))
                }
                let matches: string[] = []
                if (path.isAbsolute(instruction)) {
                    matches = await Array.fromAsync(
                        new Bun.Glob(path.basename(instruction)).scan({
                            cwd: path.dirname(instruction),
                            absolute: true,
                            onlyFiles: true,
                        }),
                    ).catch(() => [])
                } else {
                    matches = await FileSystem.globUp(instruction, Instance.directory, Instance.worktree).catch(() => [])
                }
                matches.forEach((path) => paths.add(path))
            }
        }

        const found = Array.from(paths).map((p) =>
            Bun.file(p)
                .text()
                .catch(() => "")
                .then((x) => "Instructions from: " + p + "\n" + x),
        )
        return Promise.all(found).then((result) => result.filter(Boolean))
    }

    export function summarize(providerID: string) {
        return [PROMPT_SUMMARIZE];
    }

    export function title(providerID: string) {
        return [PROMPT_TITLE];
    }

}