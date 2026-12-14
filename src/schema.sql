CREATE TABLE IF NOT EXISTS drawings (
  id SERIAL PRIMARY KEY,
  organizer_token TEXT NOT NULL UNIQUE,
  suggested_value NUMERIC(10, 2),
  reveal_date DATE,
  drawn_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS participants (
  id SERIAL PRIMARY KEY,
  drawing_id INTEGER NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  gift_suggestion TEXT,
  result_token TEXT NOT NULL UNIQUE,
  recipient_id INTEGER REFERENCES participants(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS participants_drawing_id_idx ON participants(drawing_id);
