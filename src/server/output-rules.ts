import "server-only";
import { siteConfig } from "@/config/site";
import { removeHiddenCharacters, removeVisitorTags } from "./clean-input";
import { confidentialTerms } from "./confidential-terms";

export type BlockedReason =
  | "phone-number"
  | "other-email"
  | "confidential-term";

export type GateResult =
  | { kind: "text"; text: string }
  | { kind: "blocked"; reason: BlockedReason };

// 8 or more digits with up to two separator characters between them.
const PHONE = /\+?\p{Nd}(?:[\s().-]{0,2}\p{Nd}){7,}/u;
// ISO dates and year ranges look like 8 digits. Masked only when no further digits are chained on either side.
const STANDALONE_DATE =
  /(?<![\p{Nd}+][\s().-]{0,2})(?:(?:19|20)\d{2}-\d{2}-\d{2}|(?:19|20)\d{2}-(?:19|20)\d{2})(?![\s().-]{0,2}\p{Nd})/gu;
// A phone number could still continue past a cut that ends this way.
const PHONE_MAY_CONTINUE = /[\p{Nd}+][\s().-]{0,2}$/u;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
// A cut falls after sentence-ending punctuation (and closing quotes or brackets) plus whitespace, or after a newline.
const SENTENCE_END = /[.!?]["')\]]*\s|\n/g;

const ownerEmail = siteConfig.contactEmail.toLowerCase();

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordEdge(char: string | undefined): boolean {
  return char !== undefined && /[\p{L}\p{N}_]/u.test(char);
}

type TermRule = { match: RegExp; mayContinue: RegExp[] };

function termRule(term: string): TermRule {
  const words = term.trim().split(/\s+/).map(escapeRegExp);
  const before = wordEdge(term.trim()[0]) ? "(?<![\\p{L}\\p{N}_])" : "";
  const after = wordEdge(term.trim().at(-1)) ? "(?![\\p{L}\\p{N}_])" : "";
  // For a multi-word term, a cut at the whitespace after its first words could split it across two releases.
  const mayContinue = words
    .slice(0, -1)
    .map(
      (_word, index) =>
        new RegExp(
          `${before}${words.slice(0, index + 1).join("\\s+")}\\s*$`,
          "iu",
        ),
    );
  return {
    match: new RegExp(`${before}${words.join("\\s+")}${after}`, "iu"),
    mayContinue,
  };
}

function blockedReason(
  text: string,
  terms: readonly TermRule[],
): BlockedReason | null {
  const plain = text.normalize("NFKC");
  if (PHONE.test(plain.replace(STANDALONE_DATE, "date"))) return "phone-number";
  for (const [email] of plain.matchAll(EMAIL)) {
    if (email.toLowerCase() !== ownerEmail) return "other-email";
  }
  if (terms.some((term) => term.match.test(plain))) return "confidential-term";
  return null;
}

/** Why the text breaks the output rules, or null when it may be shown and stored. */
export function findBlockedReason(
  text: string,
  terms: readonly string[] = confidentialTerms,
): BlockedReason | null {
  return blockedReason(text, terms.map(termRule));
}

function mayContinueAcrossCut(
  shownText: string,
  terms: readonly TermRule[],
): boolean {
  const plain = shownText.normalize("NFKC");
  return (
    PHONE_MAY_CONTINUE.test(plain) ||
    terms.some((term) => term.mayContinue.some((rule) => rule.test(plain)))
  );
}

export type OutputGate = {
  /** Takes the next model chunk and returns the text now safe to show, which may be empty. */
  push(chunk: string): GateResult;
  /** Checks the whole answer once more and returns the rest of the held text. */
  finish(): GateResult;
};

/**
 * Holds model text until a sentence boundary and checks everything written so far before releasing it, so a
 * blocked pattern is never partly shown, including one split across chunks. Text is released only up to a cut that
 * no blocked pattern can straddle. Once blocked, the gate stays blocked.
 *
 * Pattern rules are a backstop, not a guarantee: a model can be talked into spelling a number out in words. What
 * keeps the site safe is that the model has nothing private to leak.
 */
export function createOutputGate(
  terms: readonly string[] = confidentialTerms,
): OutputGate {
  const rules = terms.map(termRule);
  let shown = "";
  let held = "";
  let blocked: BlockedReason | null = null;

  const check = (): BlockedReason | null => {
    blocked ??= blockedReason(shown + held, rules);
    return blocked;
  };

  return {
    push(chunk) {
      if (blocked !== null) return { kind: "blocked", reason: blocked };
      // The model sometimes echoes the tags that wrap visitor text. A tag never straddles a cut: it holds no
      // sentence end, so a partial tag stays held until the rest arrives.
      held = removeVisitorTags(removeHiddenCharacters(held + chunk));
      const reason = check();
      if (reason !== null) return { kind: "blocked", reason };

      const cuts = [...held.matchAll(SENTENCE_END)].map(
        (match) => match.index + match[0].length,
      );
      for (const cut of cuts.reverse()) {
        if (mayContinueAcrossCut(shown + held.slice(0, cut), rules)) continue;
        const text = held.slice(0, cut);
        shown += text;
        held = held.slice(cut);
        return { kind: "text", text };
      }
      return { kind: "text", text: "" };
    },
    finish() {
      const reason = check();
      if (reason !== null) return { kind: "blocked", reason };
      const text = held;
      shown += text;
      held = "";
      return { kind: "text", text };
    },
  };
}
