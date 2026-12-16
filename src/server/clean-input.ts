import "server-only";

// Control (Cc), format (Cf: zero-width, bidirectional overrides, Unicode tag characters) and lone surrogate (Cs)
// code points, except newline and tab. They can hide or reorder text the visitor or the model sees.
const HIDDEN_CHARACTERS = /(?![\n\t])[\p{Cc}\p{Cf}\p{Cs}]/gu;

export function removeHiddenCharacters(text: string): string {
  return text.replace(HIDDEN_CHARACTERS, "");
}

const VISITOR_TAG = "visitor_message";
// After NFKC, so full-width brackets cannot be used to forge the tag either.
const FORGED_TAG = new RegExp(`<\\s*/?\\s*${VISITOR_TAG}\\s*>`, "gi");

/** Removes block tags until none remain, so removing one cannot assemble another. */
export function removeVisitorTags(text: string): string {
  let cleaned = text;
  for (;;) {
    const next = cleaned.replace(FORGED_TAG, "");
    if (next === cleaned) return cleaned;
    cleaned = next;
  }
}

/**
 * Cleans untrusted visitor text: pasted job posts, questions and extracted PDF text. NFKC folds look-alike forms
 * (full-width letters, ligatures) so later checks see plain characters. Forged block tags are removed until none
 * remain, so removing one cannot assemble another.
 */
export function cleanVisitorText(text: string): string {
  return removeVisitorTags(
    removeHiddenCharacters(text.replace(/\r\n?/g, "\n").normalize("NFKC")),
  );
}

/**
 * Wraps a cleaned visitor message in the data block the instructions describe. The text cannot close the block
 * early because cleanVisitorText removed every tag. This marks the data; it does not make a model obey. The defence
 * is that the model has no tools, data or secrets to reach, and the output rules check what it writes.
 */
export function visitorMessageBlock(cleanText: string): string {
  return `<${VISITOR_TAG}>\n${cleanText}\n</${VISITOR_TAG}>`;
}
