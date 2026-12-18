CREATE TABLE games (
  id TEXT PRIMARY KEY,
  answers TEXT NOT NULL,
  result_dish_ids TEXT NOT NULL,
  is_random_pick INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE choices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL UNIQUE REFERENCES games(id),
  dish_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
