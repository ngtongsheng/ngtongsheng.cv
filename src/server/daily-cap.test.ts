import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  reserveSpend,
  settleSpend,
  usageMicroUsd,
  worstCaseMicroUsd,
} from "./daily-cap";
import { createTestDatabase, type TestDatabase } from "./test-database";

let test: TestDatabase;

beforeEach(async () => {
  test = await createTestDatabase();
});
afterEach(async () => {
  await test.pglite.close();
});

async function today() {
  const [row] = await test.db.query<{ reserved: string; spent: string }>(
    "SELECT reserved_usd::text AS reserved, spent_usd::text AS spent FROM daily_spend",
  );
  return row;
}

describe("worst-case and real cost", () => {
  it("bounds input tokens by UTF-8 bytes and adds the full output budget", () => {
    // (2 bytes + 16) * 0.3 + 600 * 1.2 = 725.4 micro-dollars, rounded up.
    expect(worstCaseMicroUsd(["hi"])).toBe(726);
    expect(worstCaseMicroUsd(["é"])).toBe(worstCaseMicroUsd(["hi"]));
  });

  it("prices cache hits lower and returns null without reported usage", () => {
    const usage = {
      inputTokens: 1000,
      inputTokenDetails: {
        noCacheTokens: 0,
        cacheReadTokens: 1000,
        cacheWriteTokens: undefined,
      },
      outputTokens: 100,
      outputTokenDetails: { textTokens: 100, reasoningTokens: undefined },
      totalTokens: 1100,
    };
    expect(usageMicroUsd(usage)).toBe(126);
    expect(usageMicroUsd({ ...usage, outputTokens: undefined })).toBeNull();
  });
});

describe("reserveSpend", () => {
  it("never lets concurrent reservations exceed US$1 in total", async () => {
    const results = await Promise.all(
      Array.from({ length: 100 }, () => reserveSpend(test.db, 30_000)),
    );
    expect(results.filter((id) => id !== null)).toHaveLength(33);
    expect(await today()).toEqual({ reserved: "0.990000", spent: "0.000000" });
    const [sum] = await test.db.query<{ total: string }>(
      "SELECT sum(reserved_usd)::text AS total FROM spend_reservation",
    );
    expect(sum?.total).toBe("0.990000");
  });

  it("refuses once spent plus reserved would pass the cap", async () => {
    expect(await reserveSpend(test.db, 600_000)).not.toBeNull();
    expect(await reserveSpend(test.db, 400_001)).toBeNull();
    expect(await reserveSpend(test.db, 400_000)).not.toBeNull();
  });

  it("settles to the real cost once, freeing the rest of the hold", async () => {
    const id = await reserveSpend(test.db, 500_000);
    if (id === null) throw new Error("expected a reservation");
    await settleSpend(test.db, id, 1_000);
    await settleSpend(test.db, id, 1_000);
    expect(await today()).toEqual({ reserved: "0.000000", spent: "0.001000" });
  });

  it("counts a reservation unsettled for 5 minutes as spent", async () => {
    const id = await reserveSpend(test.db, 600_000);
    if (id === null) throw new Error("expected a reservation");
    await test.db.query(
      "UPDATE spend_reservation SET created_at = now() - interval '6 minutes' WHERE id = $1",
      [id],
    );

    expect(await reserveSpend(test.db, 500_000)).toBeNull();
    expect(await today()).toEqual({ reserved: "0.000000", spent: "0.600000" });

    // A late settlement cannot hand the stale money back.
    await settleSpend(test.db, id, 0);
    expect(await today()).toEqual({ reserved: "0.000000", spent: "0.600000" });
  });

  it("refuses when the database fails", async () => {
    await test.pglite.close();
    await expect(reserveSpend(test.db, 1)).rejects.toThrow();
    test = await createTestDatabase();
  });
});
