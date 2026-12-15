CREATE TABLE IF NOT EXISTS drawings (
  id SERIAL PRIMARY KEY,
  organizer_token TEXT NOT NULL UNIQUE,
  invitation_token TEXT NOT NULL,
  organizer_name TEXT,
  organizer_email TEXT,
  organizer_phone TEXT,
  organizer_consent_at TIMESTAMPTZ,
  description TEXT,
  suggested_value NUMERIC(10, 2),
  reveal_date DATE,
  drawn_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE drawings ADD COLUMN IF NOT EXISTS invitation_token TEXT;
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS organizer_name TEXT;
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS organizer_email TEXT;
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS organizer_phone TEXT;
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS organizer_consent_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS drawings_invitation_token_idx ON drawings(invitation_token);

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
