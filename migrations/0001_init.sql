-- users: プロフィール（身体情報・運動の好み）
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  sex TEXT NOT NULL DEFAULT 'other',            -- male/female/other
  birth_year INTEGER,
  height_cm REAL,
  weight_kg REAL,
  activity_level TEXT NOT NULL DEFAULT 'light',  -- sedentary/light/moderate/active
  fitness_level TEXT NOT NULL DEFAULT 'beginner', -- beginner/intermediate/advanced
  avail_minutes INTEGER NOT NULL DEFAULT 20,     -- 1日に運動に割ける分数
  avoid_exercises TEXT NOT NULL DEFAULT '[]',    -- JSON配列: ["running","jumping"]
  plan TEXT NOT NULL DEFAULT 'free',             -- free/paid (Phase2)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- meals: 解析・補正後の食事記録
CREATE TABLE meals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  photo_hash TEXT,               -- 画像は既定で非保存。保存する場合のみハッシュを残す
  items_json TEXT NOT NULL,      -- 解析・補正後の品目配列（JSON）
  kcal_low INTEGER NOT NULL,
  kcal_high INTEGER NOT NULL,
  kcal_final INTEGER NOT NULL,   -- ユーザー補正後の確定値
  protein_g REAL NOT NULL DEFAULT 0,
  fat_g REAL NOT NULL DEFAULT 0,
  carb_g REAL NOT NULL DEFAULT 0,
  mode TEXT NOT NULL DEFAULT 'after', -- 'after' | 'pre'（食べる前モード、Phase2）
  eaten_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_meals_user_eaten ON meals(user_id, eaten_at);

-- workouts: 実施した運動・相殺記録
CREATE TABLE workouts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  meal_id TEXT REFERENCES meals(id),
  exercise TEXT NOT NULL,
  mets REAL NOT NULL,
  minutes INTEGER NOT NULL,
  kcal_burned INTEGER NOT NULL,
  done_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_workouts_user_done ON workouts(user_id, done_at);

-- daily_summary: 集計キャッシュ（都度算出も可だが高速化のため保持）
CREATE TABLE daily_summary (
  user_id TEXT NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,          -- YYYY-MM-DD
  intake_kcal INTEGER NOT NULL DEFAULT 0,
  burned_kcal INTEGER NOT NULL DEFAULT 0,
  bmr INTEGER NOT NULL DEFAULT 0,
  tdee INTEGER NOT NULL DEFAULT 0,
  surplus INTEGER NOT NULL DEFAULT 0,
  balanced INTEGER NOT NULL DEFAULT 0,  -- 0/1 ストリーク用
  PRIMARY KEY (user_id, date)
);

-- rate_limits: 無料プランのanalyze回数制限（KVでも可だが監査用にD1にも残す）
CREATE TABLE rate_limits (
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,           -- YYYY-MM-DD
  analyze_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);
