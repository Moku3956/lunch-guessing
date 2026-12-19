import { stepRequestSchema } from "../../../../schemas/game.ts";
import { playStep, type StepRejection } from "../../../../server/usecases/game.ts";
import { getStore } from "../../../../server/infrastructure/default-store.ts";
import { errorResponse, parseBody } from "../http.ts";

function rejectionResponse(rejection: StepRejection): Response {
  switch (rejection.reason) {
    case "too_many_answers":
      return errorResponse("too_many_answers", `answers must have at most ${rejection.max} items`);
    case "unknown_question":
      return errorResponse("unknown_question", `unknown questionId: ${rejection.questionId}`);
    case "duplicate_question":
      return errorResponse("duplicate_question", `questionId appears more than once: ${rejection.questionId}`);
  }
}

export async function POST(request: Request): Promise<Response> {
  const parsed = await parseBody(request, stepRequestSchema);
  if (!parsed.ok) return parsed.response;

  const out = await playStep(parsed.data, getStore);
  if (!out.ok) return rejectionResponse(out.rejection);
  return Response.json(out.response, { status: 200 });
}
