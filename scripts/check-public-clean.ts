import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// This repo is public: paths that hold private or visitor material and terms that must never reappear.
// The terms live only here; this file and its test are skipped by the content scan.
const DENIED_PATHS = [
  "docs/loops/02-night-cv-logo",
  "docs/loops/03-finago-genai",
  "docs/loops/05-company-agent",
  "docs/loops/06-cv-download-log",
  "docs/loops/07-job-apply",
  ".claude/skills/job-apply",
  "docs/job-apply",
  "docs/chat-reviews",
];
const DENIED_TERMS = ["finago"];
const SELF_FILES = [
  "scripts/check-public-clean.ts",
  "scripts/check-public-clean.test.ts",
];

function hasNul(content: Buffer): boolean {
  return content.subarray(0, 8000).includes(0);
}

export function findOffenders(root: string): string[] {
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  )
    .split("\0")
    .filter((file) => file !== "");
  const offenders: string[] = [];
  for (const file of files) {
    const lowerPath = file.toLowerCase();
    const deniedPath = DENIED_PATHS.find(
      (path) => file === path || file.startsWith(`${path}/`),
    );
    if (deniedPath !== undefined) {
      offenders.push(`${file}: denied path ${deniedPath}`);
      continue;
    }
    const pathTerm = DENIED_TERMS.find((term) => lowerPath.includes(term));
    if (pathTerm !== undefined) {
      offenders.push(`${file}: denied term in path`);
      continue;
    }
    if (SELF_FILES.includes(file)) continue;
    const content = readFileSync(join(root, file));
    if (hasNul(content)) continue;
    const text = content.toString("utf8").toLowerCase();
    const term = DENIED_TERMS.find((candidate) => text.includes(candidate));
    if (term !== undefined) offenders.push(`${file}: denied term in content`);
  }
  return offenders;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const offenders = findOffenders(process.cwd());
  if (offenders.length > 0) {
    console.error(`Public-repo guard failed:\n${offenders.join("\n")}`);
    process.exitCode = 1;
  }
}
