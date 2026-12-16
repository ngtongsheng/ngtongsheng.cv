export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  blockedReason: string | null;
  at: string;
}

export interface StoredConversation {
  id: string;
  visitorKey: string;
  company: string | null;
  startedAt: Date;
  messages: ChatMessage[];
}

export interface ExportedConversation {
  alias: string;
  visitor: string;
  company: string | null;
  startedAt: string;
  messages: ChatMessage[];
}

export interface FilteredChats {
  conversations: ExportedConversation[];
  droppedOwner: number;
  droppedTest: number;
}

export interface Exclusions {
  ownerKeys: ReadonlySet<string>;
  knownQuestions: readonly string[];
}

// NFKC because the site folds visitor text that way before storing it.
function normalise(text: string): string {
  return text.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Drops the owner's and scripted test conversations, then replaces visitor keys and conversation ids with aliases
 * numbered in input order. Output is built field by field so no raw identifier can pass through.
 */
export function filterChats(
  stored: readonly StoredConversation[],
  { ownerKeys, knownQuestions }: Exclusions,
): FilteredChats {
  const scripted = new Set(knownQuestions.map(normalise));
  const visitors = new Map<string, string>();
  const result: FilteredChats = {
    conversations: [],
    droppedOwner: 0,
    droppedTest: 0,
  };

  for (const { visitorKey, company, startedAt, messages } of stored) {
    if (ownerKeys.has(visitorKey)) {
      result.droppedOwner += 1;
      continue;
    }
    const isTest = messages.some(
      ({ role, content }) =>
        role === "user" && scripted.has(normalise(content)),
    );
    if (isTest) {
      result.droppedTest += 1;
      continue;
    }
    const visitor = visitors.get(visitorKey) ?? `visitor-${visitors.size + 1}`;
    visitors.set(visitorKey, visitor);
    result.conversations.push({
      alias: `chat-${result.conversations.length + 1}`,
      visitor,
      company,
      startedAt: startedAt.toISOString(),
      messages: messages.map(({ role, content, blockedReason, at }) => ({
        role,
        content,
        blockedReason,
        at: new Date(at).toISOString(),
      })),
    });
  }
  return result;
}
