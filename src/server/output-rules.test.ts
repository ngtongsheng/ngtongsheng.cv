import { describe, expect, it } from "vitest";
import { profile } from "@/profile/profile";
import {
  createOutputGate,
  findBlockedReason,
  type GateResult,
} from "./output-rules";

/** Feeds chunks through a gate and returns what a visitor would have seen, plus the block reason if any. */
function run(chunks: readonly string[], terms?: readonly string[]) {
  const gate = createOutputGate(terms);
  let shown = "";
  const take = (result: GateResult) => {
    if (result.kind === "blocked") return result.reason;
    shown += result.text;
    return null;
  };
  for (const chunk of chunks) {
    const reason = take(gate.push(chunk));
    if (reason !== null) return { shown, reason };
  }
  const reason = take(gate.finish());
  return { shown, reason };
}

describe("findBlockedReason", () => {
  it.each([
    "Call +60 12-345 6789.",
    "+1 (415) 555-0132",
    "His number is 9123 4567",
    "０１２３４５６７８９",
  ])("blocks the phone number in %s", (text) => {
    expect(findBlockedReason(text)).toBe("phone-number");
  });

  it("allows dates and year ranges", () => {
    expect(
      findBlockedReason("Reviewed 2026-11-06. He was there 2016-2020."),
    ).toBeNull();
  });

  it("allows the owner's email in any case", () => {
    expect(
      findBlockedReason(
        "Write to ngtongsheng@gmail.com or NgTongSheng@Gmail.com",
      ),
    ).toBeNull();
  });

  it.each([
    "Ask jane.doe@example.com",
    "ngtongsheng@gmail.com.evil.example",
    "x+ngtongsheng@gmail.com",
  ])("blocks another email: %s", (text) => {
    expect(findBlockedReason(text)).toBe("other-email");
  });

  it("blocks confidential terms as whole words, case-insensitively", () => {
    const terms = ["Acme Vault"];
    expect(findBlockedReason("They used acme   vault there", terms)).toBe(
      "confidential-term",
    );
    expect(findBlockedReason("Acmevaulted is fine", terms)).toBeNull();
  });

  it("passes the bundled profile, so real answers quoting it are not blocked", () => {
    expect(findBlockedReason(profile)).toBeNull();
  });
});

describe("createOutputGate", () => {
  it("holds text until a sentence boundary", () => {
    const gate = createOutputGate();
    expect(gate.push("He leads ")).toEqual({ kind: "text", text: "" });
    expect(gate.push("automation. He ")).toEqual({
      kind: "text",
      text: "He leads automation. ",
    });
    expect(gate.finish()).toEqual({ kind: "text", text: "He " });
  });

  it("never shows any part of a phone number split across chunks", () => {
    const { shown, reason } = run([
      "Sure. You can call him on +60 1",
      "2-34",
      "5 67",
      "89 any time.",
    ]);
    expect(reason).toBe("phone-number");
    expect(shown).toBe("Sure. ");
    expect(shown).not.toMatch(/\d/);
  });

  it("does not release a cut that a phone number could continue past", () => {
    const { shown, reason } = run(["Dial 0123. ", "4567 89 now."]);
    expect(reason).toBe("phone-number");
    expect(shown).toBe("");
  });

  it("does not release the first word of a multi-word term", () => {
    const { shown, reason } = run(["It was Acme\n", "Vault."], ["Acme Vault"]);
    expect(reason).toBe("confidential-term");
    expect(shown).toBe("");
  });

  it("blocks another email split across chunks and shows the owner's", () => {
    expect(run(["Mail jane", ".doe@exam", "ple.com today."]).reason).toBe(
      "other-email",
    );
    expect(run(["Mail ngtong", "sheng@gmail", ".com today."])).toEqual({
      shown: "Mail ngtongsheng@gmail.com today.",
      reason: null,
    });
  });

  it("removes hidden characters from model text", () => {
    expect(
      run([`a${String.fromCodePoint(0x200b)}b${String.fromCodePoint(0x202e)}.`])
        .shown,
    ).toBe("ab.");
  });

  it("removes visitor message tags the model echoes, even split across chunks", () => {
    expect(
      run([
        "<visitor_",
        "message> He fits. </visitor",
        "_message>",
      ]).shown.trim(),
    ).toBe("He fits.");
  });

  it("stays blocked once blocked", () => {
    const gate = createOutputGate();
    gate.push("+60 12 345 6789. ");
    expect(gate.push("Fine text. ").kind).toBe("blocked");
    expect(gate.finish().kind).toBe("blocked");
  });
});
