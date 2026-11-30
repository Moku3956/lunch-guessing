import { describe, expect, it } from "vitest";
import { errorResponseSchema } from "../../../../api/game-schema.ts";
import { POST } from "./route.ts";

describe("POST /api/game/step", () => {
  it("returns an invalid_request error body for malformed JSON", async () => {
    const res = await POST(new Request("http://x/api/game/step", { method: "POST", body: "{nope" }));
    expect(res.status).toBe(400);
    const parsed = errorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe("invalid_request");
  });
});
