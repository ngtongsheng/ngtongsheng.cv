// Usage: node art/run-blender.mjs <script.py> [args]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const blender =
  process.env.BLENDER ??
  join(homedir(), "tools/blender/blender-5.3.1-windows-x64/blender.exe");
const [script, ...args] = process.argv.slice(2);

if (script === undefined) {
  console.error("Usage: node art/run-blender.mjs <script.py> [args]");
  process.exit(2);
}
if (!existsSync(blender)) {
  console.error(`No Blender at ${blender}. See art/README.md or set BLENDER.`);
  process.exit(2);
}

// Another app on the art PC leaks PYTHONPATH, which would shadow Blender's own modules.
const { PYTHONPATH, ...env } = process.env;
const run = spawnSync(
  blender,
  [
    "--background",
    "--factory-startup",
    "--python-exit-code",
    "1",
    "--python",
    script,
    "--",
    ...args,
  ],
  { env, stdio: "inherit" },
);
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
