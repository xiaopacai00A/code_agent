import yargs from "yargs";
import { EOL } from "os";
import { hideBin } from "yargs/helpers";
import { RunCommand } from "./cli/cmd/run";
import { NamedError } from "./utils/error";
import { Log } from "./utils/log";
import { UI } from "./cli/ui";
import { FormatError } from "./cli/error";

process.on("unhandledRejection", (e) => {
    Log.Default.error("rejection", {
        e: e instanceof Error ? e.message : e,
    })
})

process.on("uncaughtException", (e) => {
    Log.Default.error("exception", {
        e: e instanceof Error ? e.message : e,
    })
})

const cli = yargs(hideBin(process.argv))
    .scriptName("opencode")
    .help("help", "show help")
    .alias("help", "h")
    .version("version", "show version number", "1.0.0")
    .alias("version", "v")
    .option("print-logs", {
        describe: "print logs to stderr",
        type: "boolean",
    })
    .option("log-level", {
        describe: "log level",
        type: "string",
        choices: ["DEBUG", "INFO", "WARN", "ERROR"],
    })
    .middleware(async (opts) => {
        await Log.init({
            print: process.argv.includes("--print-logs"),
            dev: true,
            level: (() => {
                if (opts.logLevel) return opts.logLevel as Log.Level
                return "DEBUG"
            })(),
        })

        process.env["OPENCODE"] = "1"

        Log.Default.info("opencode", {
            version: "1.0.0",
            args: process.argv.slice(2),
        })
    })
    .usage("\n" + UI.logo())
    .command(RunCommand)
    .fail((msg) => {
        if (
            msg.startsWith("Unknown argument") ||
            msg.startsWith("Not enough non-option arguments") ||
            msg.startsWith("Invalid values:")
        ) {
            cli.showHelp("log")
        }
        process.exit(1)
    })
    .strict()

try {
    console.error('running into cli.parse');
    await cli.parse()
} catch (e) {
    let data: Record<string, any> = {}
    if (e instanceof NamedError) {
        const obj = e.toObject()
        Object.assign(data, {
            ...obj.data,
        })
    }

    if (e instanceof Error) {
        Object.assign(data, {
            name: e.name,
            message: e.message,
            cause: e.cause?.toString(),
            stack: e.stack,
        })
    }

    if (e instanceof ResolveMessage) {
        Object.assign(data, {
            name: e.name,
            message: e.message,
            code: e.code,
            specifier: e.specifier,
            referrer: e.referrer,
            position: e.position,
            importKind: e.importKind,
        })
    }
    Log.Default.error("fatal", data)
    const formatted = FormatError(e)
    if (formatted) UI.error(formatted)
    if (formatted === undefined) {
        UI.error("Unexpected error, check log file at " + Log.file() + " for more details" + EOL)
        console.error(e)
    }
    process.exitCode = 1
} finally {
    // Some subprocesses don't react properly to SIGTERM and similar signals.
    // Most notably, some docker-container-based MCP servers don't handle such signals unless
    // run using `docker run --init`.
    // Explicitly exit to avoid any hanging subprocesses.
    process.exit()
}
