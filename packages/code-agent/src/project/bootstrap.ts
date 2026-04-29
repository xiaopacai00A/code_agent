import { Format } from "../format"
import { FileWatcher } from "../file/watcher"
import { File } from "../file"
import { Flag } from "../flag/flag"

export async function InstanceBootstrap() {
  if (Flag.FARRISCODE_EXPERIMENTAL_NO_BOOTSTRAP) return
  Format.init()
  FileWatcher.init()
  File.init()
}
