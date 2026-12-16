import { describe, expect, it } from "vitest";
import { createClient } from "@libsql/client";
import { runMigrations } from "./migrate.ts";

describe("runMigrations", () => {
  it("is safe to run twice", async () => {
    const client = createClient({ url: ":memory:" });
    const first = await runMigrations(client);
    const second = await runMigrations(client);
    expect(first.length).toBeGreaterThan(0);
    expect(second).toEqual([]);
  });
});
