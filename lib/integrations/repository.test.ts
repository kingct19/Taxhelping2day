import { describe, expect, it } from "vitest";
import { createMemoryRepository, type StoredConnection } from "@/lib/integrations/repository";

const connection: StoredConnection = {
  provider: "google",
  token: "old",
  refresh: "r1",
  expiresAt: null,
  accountLabel: "Firm",
  config: {},
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("integrations repository", () => {
  it("claims an event once until it is released", async () => {
    const repo = createMemoryRepository();
    const event = { id: "evt_1", type: "invoice.paid", account: "acct_1" };
    expect(await repo.claimEvent(event)).toBe(true);
    expect(await repo.claimEvent(event)).toBe(false);
    await repo.releaseEvent("evt_1");
    expect(await repo.claimEvent(event)).toBe(true);
  });

  it("only swaps a connection that nobody changed since it was read", async () => {
    const repo = createMemoryRepository();
    await repo.writeConnection(connection);
    const first = { ...connection, token: "a", updatedAt: "2026-01-01T00:01:00.000Z" };
    const second = { ...connection, token: "b", updatedAt: "2026-01-01T00:01:01.000Z" };
    expect(await repo.swapConnection(first, connection.updatedAt)).toBe(true);
    expect(await repo.swapConnection(second, connection.updatedAt)).toBe(false);
    expect((await repo.readConnection("google"))?.token).toBe("a");
  });

  it("prunes old sign-in states and webhook events", async () => {
    const repo = createMemoryRepository();
    await repo.putState("s1", "google");
    await repo.recordEvent({ id: "evt_old", type: "invoice.paid", account: "acct_1" });
    await repo.pruneExpired(new Date(Date.now() + 100 * 24 * 60 * 60 * 1000));
    expect(await repo.takeState("s1")).toBeNull();
    expect(await repo.hasEvent("evt_old")).toBe(false);
  });
});
