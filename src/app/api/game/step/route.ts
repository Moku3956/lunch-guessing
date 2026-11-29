import { playStep } from "../../../../api/game.ts";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "invalid_request", message: "request body must be valid JSON" } },
      { status: 400 },
    );
  }
  const { status, body: responseBody } = playStep(body);
  return Response.json(responseBody, { status });
}
