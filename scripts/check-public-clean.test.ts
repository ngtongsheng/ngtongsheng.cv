import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findOffenders } from "./check-public-clean.ts";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "public-clean-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function track(file: string, content: string | Buffer = "ok"): void {
  const full = join(root, file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
  execFileSync("git", ["add", "-f", file], { cwd: root });
}

describe("findOffenders", () => {
  it("passes a clean tree", () => {
    track("README.md", "hello");
    track(
      "chat-review/reports/2026-12-15.md",
      "kept local, ignored in real repo",
    );
    expect(findOffenders(root)).toEqual([]);
  });

  it("flags a denied path and anything below it", () => {
    track("docs/chat-reviews/x.md");
    track("docs/loops/05-company-agent/loop.md");
    track("docs/loops/07-job-apply/loop.md");
    track(".claude/skills/job-apply/SKILL.md");
    track("docs/job-apply/criteria.example.json");
    expect(findOffenders(root)).toEqual([
      expect.stringContaining(".claude/skills/job-apply/SKILL.md"),
      expect.stringContaining("docs/chat-reviews/x.md"),
      expect.stringContaining("docs/job-apply/criteria.example.json"),
      expect.stringContaining("docs/loops/05-company-agent/loop.md"),
      expect.stringContaining("docs/loops/07-job-apply/loop.md"),
    ]);
  });

  it("does not flag a sibling path that only shares the prefix", () => {
    track("docs/chat-reviews-notes.md");
    expect(findOffenders(root)).toEqual([]);
  });

  it("flags a denied term in content regardless of case", () => {
    track("docs/notes.md", "worked at FinAgo once");
    expect(findOffenders(root)).toEqual([
      expect.stringContaining("docs/notes.md"),
    ]);
  });

  it("flags a denied term in a file name", () => {
    track("docs/finago.txt");
    expect(findOffenders(root)).toEqual([
      expect.stringContaining("docs/finago.txt"),
    ]);
  });

  it("skips binary files", () => {
    track("public/clip.bin", Buffer.from([0, 1, 2, ...Buffer.from("finago")]));
    expect(findOffenders(root)).toEqual([]);
  });

  it("flags untracked files that are not gitignored", () => {
    mkdirSync(join(root, "docs/chat-reviews"), { recursive: true });
    writeFileSync(join(root, "docs/chat-reviews/x.md"), "ok");
    expect(findOffenders(root)).toEqual([
      expect.stringContaining("docs/chat-reviews/x.md"),
    ]);
  });

  it("ignores gitignored files such as chat-review/reports", () => {
    writeFileSync(join(root, ".gitignore"), "/chat-review/\n");
    track(".gitignore", "/chat-review/\n");
    mkdirSync(join(root, "chat-review/reports"), { recursive: true });
    writeFileSync(join(root, "chat-review/reports/a.md"), "finago");
    expect(findOffenders(root)).toEqual([]);
  });
});
