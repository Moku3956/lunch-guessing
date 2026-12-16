import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client";
import type { GameStore, NewGame, SavedGame } from "./game-store.ts";

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Error && /UNIQUE constraint failed/i.test(e.message);
}

function isForeignKeyViolation(e: unknown): boolean {
  return e instanceof Error && /FOREIGN KEY constraint failed/i.test(e.message);
}

export function createLibsqlGameStore(client: Client): GameStore {
  return {
    async saveGame(game: NewGame) {
      const id = randomUUID();
      await client.execute({
        sql: "INSERT INTO games (id, answers, result_dish_ids, is_random_pick, created_at) VALUES (?, ?, ?, ?, ?)",
        args: [
          id,
          JSON.stringify(game.answers),
          JSON.stringify(game.resultDishIds),
          game.isRandomPick ? 1 : 0,
          new Date().toISOString(),
        ],
      });
      return id;
    },

    async getGame(gameId) {
      const { rows } = await client.execute({ sql: "SELECT * FROM games WHERE id = ?", args: [gameId] });
      const row = rows[0];
      if (!row) return null;
      const saved: SavedGame = {
        id: String(row.id),
        answers: JSON.parse(String(row.answers)),
        resultDishIds: JSON.parse(String(row.result_dish_ids)),
        isRandomPick: Number(row.is_random_pick) === 1,
        createdAt: String(row.created_at),
      };
      return saved;
    },

    async recordChoice(gameId, dishId) {
      try {
        await client.execute({
          sql: "INSERT INTO choices (game_id, dish_id, created_at) VALUES (?, ?, ?)",
          args: [gameId, dishId, new Date().toISOString()],
        });
        return { ok: true };
      } catch (e) {
        if (isUniqueViolation(e)) return { ok: false, reason: "already_chosen" };
        if (isForeignKeyViolation(e)) return { ok: false, reason: "game_not_found" };
        throw e;
      }
    },

    async listChoicesAfter(afterChoiceId) {
      const { rows } = await client.execute({
        sql: "SELECT c.id, c.dish_id, g.answers FROM choices c JOIN games g ON g.id = c.game_id WHERE c.id > ? ORDER BY c.id ASC",
        args: [afterChoiceId],
      });
      return rows.map((row) => ({
        id: Number(row.id),
        dishId: String(row.dish_id),
        answers: JSON.parse(String(row.answers)),
      }));
    },
  };
}
