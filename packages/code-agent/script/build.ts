#!/usr/bin/env bun
import path from "path"
import { $ } from "bun"
import { fileURLToPath } from "url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const dir = path.resolve(__dirname, "..")

process.chdir(dir)

import pkg from "../package.json"

const singleFlag = process.argv.includes("--single")

const allTargets = [
  // ["windows", "x64"],
  // ["linux", "arm64"],
  // ["linux", "x64"],
  // ["linux", "x64-baseline"],
  // ["darwin", "x64"],
  // ["darwin", "x64-baseline"],
  ["darwin", "arm64"],
]

const targets = singleFlag
  ? allTargets.filter(([os, arch]) => os === process.platform && arch === process.arch)
  : allTargets

await $`rm -rf dist`

const binaries: Record<string, string> = {}
for (const [os, arch] of targets) {
  console.log(`building ${os}-${arch}`)
  await $`mkdir -p bin`

  // const watcher = `@parcel/watcher-${os === "windows" ? "win32" : os}-${arch.replace("-baseline", "")}${os === "linux" ? "-glibc" : ""}`
  // await $`mkdir -p ../../node_modules/${watcher}`
  // await $`npm pack ${watcher}`.cwd(path.join(dir, "../../node_modules")).quiet()
  // await $`tar -xf ../../node_modules/${watcher.replace("@parcel/", "parcel-")}-*.tgz -C ../../node_modules/${watcher} --strip-components=1`

  // const parserWorker = fs.realpathSync(path.resolve(dir, "./node_modules/@opentui/core/parser.worker.js"))
  await Bun.build({
    conditions: ["browser"],
    tsconfig: "./tsconfig.json",
    sourcemap: "external",
    compile: {
      target: `bun-${os}-${arch}` as any,
      outfile: `bin/code-agent`,
      execArgv: [`--user-agent=code-agent/1.0.0}`, `--env-file=""`, `--`],
      windows: {},
    },
    entrypoints: ["./src/index.ts"],
    define: {
      FARRISCODE_VERSION: `'1.0.0'`,
    },
  })
}

export { binaries }
