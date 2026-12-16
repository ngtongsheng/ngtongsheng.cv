import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createConversation } from "./conversation";
import {
  recordBotCheck,
  takeConversationMessage,
  takeSessionStart,
  takeVisitorMessage,
  takeVisitorTailoredCv,
} from "./limits";
import { createTestDatabase, type TestDatabase } from "./test-database";

let test: TestDatabase;

beforeEach(async () => {
  test = await createTestDatabase();
});
afterEach(async () => {
  await test.pglite.close();
});

async function takeMany(take: () => Promise<boolean>, times: number) {
  return Promise.all(Array.from({ length: times }, take));
}

describe("windowed limits", () => {
  it("allows 40 messages per visitor per day and refuses request 41", async () => {
    const taken = await takeMany(() => takeVisitorMessage(test.db, "a"), 41);
    expect(taken.filter(Boolean)).toHaveLength(40);
    expect(await takeVisitorMessage(test.db, "a")).toBe(false);
    expect(await takeVisitorMessage(test.db, "b")).toBe(true);
  });

  it("allows 10 sessions per visitor per hour", async () => {
    const taken = await takeMany(() => takeSessionStart(test.db, "a"), 12);
    expect(taken.filter(Boolean)).toHaveLength(10);
  });

  it("allows 3 tailored CVs per visitor per day, apart from messages", async () => {
    const taken = await takeMany(() => takeVisitorTailoredCv(test.db, "a"), 5);
    expect(taken.filter(Boolean)).toHaveLength(3);
    expect(await takeVisitorMessage(test.db, "a")).toBe(true);
    expect(await takeVisitorTailoredCv(test.db, "b")).toBe(true);
  });

  it("starts a new window when the old one has passed", async () => {
    await takeMany(() => takeVisitorMessage(test.db, "a"), 40);
    await test.db.query(
      "UPDATE usage_counter SET window_start = window_start - interval '1 day'",
    );
    expect(await takeVisitorMessage(test.db, "a")).toBe(true);
  });
});

describe("conversation limits", () => {
  it("asks for a bot check every 10 messages and stops at 20", async () => {
    const id = await createConversation(test.db, "a");
    const take = () => takeConversationMessage(test.db, id);
    for (let i = 0; i < 10; i++) expect(await take()).toBe("ok");
    expect(await take()).toBe("verify-again");
    await recordBotCheck(test.db, id);
    for (let i = 0; i < 10; i++) expect(await take()).toBe("ok");
    await recordBotCheck(test.db, id);
    expect(await take()).toBe("conversation-full");
  });

  it("asks for a new session when the conversation is gone", async () => {
    const missing = "00000000-0000-4000-8000-000000000000";
    expect(await takeConversationMessage(test.db, missing)).toBe(
      "verify-again",
    );
    expect(await recordBotCheck(test.db, missing)).toBe(false);
  });
});
