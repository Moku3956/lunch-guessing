import { describe, expect, it } from "vitest";
import { errorResponseSchema } from "../../../../schemas/game.ts";
import { POST } from "./route.ts";

describe("POST /api/game/choice", () => {
  it("returns an invalid_request error body for malformed JSON", async () => {
    const res = await POST(new Request("http://x/api/game/choice", { method: "POST", body: "{nope" }));
    expect(res.status).toBe(400);
    expect(errorResponseSchema.parse(await res.json()).error.code).toBe("invalid_request");
  });
});
