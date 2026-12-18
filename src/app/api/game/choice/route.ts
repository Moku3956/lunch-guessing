import { choiceRequestSchema, type ChoiceRequest } from "../../../../schemas/game.ts";
import { recordChoice, type ChoiceRejection } from "../../../../server/usecases/game.ts";
import { getStore } from "../../../../server/infrastructure/default-store.ts";
import { errorResponse, parseBody } from "../http.ts";

function rejectionResponse(rejection: ChoiceRejection, { gameId, dishId }: ChoiceRequest): Response {
  switch (rejection.reason) {
    case "unknown_game":
      return errorResponse("unknown_game", `no saved game: ${gameId}`, 404);
    case "dish_not_in_result":
      return errorResponse("dish_not_in_result", `dishId is not in this game's result: ${dishId}`);
    case "choice_already_made":
      return errorResponse("choice_already_made", "this game already has a choice", 409);
  }
}

export async function POST(request: Request): Promise<Response> {
  const parsed = await parseBody(request, choiceRequestSchema);
  if (!parsed.ok) return parsed.response;

  let out;
  try {
    out = await recordChoice(parsed.data, getStore());
  } catch (error) {
    console.error("failed to record Choice", error);
    return new Response(null, { status: 500 });
  }
  if (!out.ok) return rejectionResponse(out.rejection, parsed.data);
  return new Response(null, { status: 204 });
}
