import { describe, expect, it } from "vitest";
import { filterChats, type StoredConversation } from "./chat-filter";

const exclude = {
  ownerKeys: new Set(["owner-key"]),
  knownQuestions: ["Does he know Python?", "他做过哪些工作？"],
};

function conversation(
  id: string,
  visitorKey: string,
  ...questions: string[]
): StoredConversation {
  return {
    id,
    visitorKey,
    company: "acme",
    startedAt: new Date("2026-11-01T08:00:00Z"),
    messages: questions.flatMap((content) => [
      {
        role: "user" as const,
        content,
        blockedReason: null,
        at: "2026-11-01T08:00:01.5+00:00",
      },
      {
        role: "assistant" as const,
        content: "An answer.",
        blockedReason: null,
        at: "2026-11-01T08:00:02+00:00",
      },
    ]),
  };
}

describe("filterChats", () => {
  it("drops conversations from an owner key", () => {
    const result = filterChats(
      [conversation("id-a", "owner-key", "What did he build?")],
      exclude,
    );

    expect(result).toEqual({
      conversations: [],
      droppedOwner: 1,
      droppedTest: 0,
    });
  });

  it("drops a conversation with a known question in any case or spacing", () => {
    const result = filterChats(
      [
        conversation("id-a", "key-a", "Hello", "  does HE\n know   python? "),
        // Stored messages are NFKC folded, so the full-width question mark arrives as an ASCII one.
        conversation("id-b", "key-b", "他做过哪些工作?"),
      ],
      exclude,
    );

    expect(result).toEqual({
      conversations: [],
      droppedOwner: 0,
      droppedTest: 2,
    });
  });

  it("keeps a real visitor, even one the assistant quoted a known question to", () => {
    const real = conversation("id-a", "key-a", "Does he know Python well?");
    real.messages.push({
      role: "assistant",
      content: "Does he know Python?",
      blockedReason: "contact",
      at: "2026-11-01T08:00:03+00:00",
    });

    const result = filterChats([real], exclude);

    expect(result.droppedTest).toBe(0);
    expect(result.conversations).toEqual([
      {
        alias: "chat-1",
        visitor: "visitor-1",
        company: "acme",
        startedAt: "2026-11-01T08:00:00.000Z",
        messages: [
          {
            role: "user",
            content: "Does he know Python well?",
            blockedReason: null,
            at: "2026-11-01T08:00:01.500Z",
          },
          {
            role: "assistant",
            content: "An answer.",
            blockedReason: null,
            at: "2026-11-01T08:00:02.000Z",
          },
          {
            role: "assistant",
            content: "Does he know Python?",
            blockedReason: "contact",
            at: "2026-11-01T08:00:03.000Z",
          },
        ],
      },
    ]);
  });

  it("numbers kept chats in order, reuses a visitor's alias and leaks no raw key or id", () => {
    const result = filterChats(
      [
        conversation("id-owner", "owner-key", "Hi"),
        conversation("id-a", "key-a", "First"),
        conversation("id-b", "key-b", "Second"),
        conversation("id-c", "key-a", "Third"),
      ],
      exclude,
    );

    expect(
      result.conversations.map(({ alias, visitor }) => [alias, visitor]),
    ).toEqual([
      ["chat-1", "visitor-1"],
      ["chat-2", "visitor-2"],
      ["chat-3", "visitor-1"],
    ]);
    expect(JSON.stringify(result)).not.toMatch(
      /key-a|key-b|owner-key|id-owner|id-a|id-b|id-c/,
    );
  });
});
