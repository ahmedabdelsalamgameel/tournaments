-- Tournaments platform schema (PostgreSQL). Run manually.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('system_admin', 'tournament_admin');
CREATE TYPE tournament_status AS ENUM ('upcoming', 'ongoing', 'finished');
CREATE TYPE match_status AS ENUM ('scheduled', 'live', 'finished', 'postponed');
CREATE TYPE match_stage AS ENUM ('group', 'round_of_16', 'quarter', 'semi', 'third_place', 'final');
CREATE TYPE poll_type AS ENUM ('best_player', 'best_goalkeeper', 'top_scorer', 'man_of_match', 'custom');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'tournament_admin',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  address TEXT,
  map_url TEXT
);

CREATE TABLE tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_ar TEXT,
  description_en TEXT,
  cover_url TEXT,
  start_date DATE,
  end_date DATE,
  teams_count INT NOT NULL CHECK (teams_count >= 2),
  groups_count INT NOT NULL DEFAULT 1 CHECK (groups_count >= 1),
  status tournament_status NOT NULL DEFAULT 'upcoming',
  champion_team_id UUID,
  runner_up_team_id UUID,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Scoped admins: which tournaments a tournament_admin may manage
CREATE TABLE tournament_admins (
  tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (tournament_id, user_id)
);

CREATE TABLE tournament_venues (
  tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
  venue_id UUID REFERENCES venues(id) ON DELETE CASCADE,
  PRIMARY KEY (tournament_id, venue_id)
);

CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  logo_url TEXT,
  description_ar TEXT,
  description_en TEXT,
  group_label TEXT,            -- set by random draw (A, B, ...)
  draw_position INT
);

ALTER TABLE tournaments
  ADD FOREIGN KEY (champion_team_id) REFERENCES teams(id) ON DELETE SET NULL,
  ADD FOREIGN KEY (runner_up_team_id) REFERENCES teams(id) ON DELETE SET NULL;

-- Public player profiles (no accounts)
CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  photo_url TEXT,
  position TEXT,               -- GK, DEF, MID, FWD
  shirt_number INT,
  rating NUMERIC(3,1) CHECK (rating BETWEEN 0 AND 10),
  bio_ar TEXT,
  bio_en TEXT
);

CREATE TABLE player_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  year INT
);

CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  stage match_stage NOT NULL DEFAULT 'group',
  group_label TEXT,
  home_team_id UUID REFERENCES teams(id),
  away_team_id UUID REFERENCES teams(id),
  venue_id UUID REFERENCES venues(id),
  kickoff_at TIMESTAMPTZ,
  home_score INT,
  away_score INT,
  status match_status NOT NULL DEFAULT 'scheduled',
  CHECK (home_team_id IS DISTINCT FROM away_team_id)
);

CREATE TABLE match_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id UUID REFERENCES players(id),
  event_type TEXT NOT NULL,    -- goal, assist, yellow, red
  minute INT
);

-- Voting
CREATE TABLE polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  match_id UUID REFERENCES matches(id) ON DELETE CASCADE,
  type poll_type NOT NULL,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  public_token TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'), -- used in QR URL
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

-- Optional explicit candidates; if empty, app uses all tournament (or match) players
CREATE TABLE poll_candidates (
  poll_id UUID REFERENCES polls(id) ON DELETE CASCADE,
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY (poll_id, player_id)
);

CREATE TABLE votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  voter_hash TEXT NOT NULL,    -- hash(cookie id + ip + user agent)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_id, voter_hash) -- one vote per device per poll
);

CREATE TABLE awards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  poll_id UUID REFERENCES polls(id) ON DELETE SET NULL,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL
);

CREATE INDEX idx_teams_tournament ON teams(tournament_id);
CREATE INDEX idx_players_team ON players(team_id);
CREATE INDEX idx_matches_tournament ON matches(tournament_id, kickoff_at);
CREATE INDEX idx_polls_window ON polls(starts_at, ends_at);
CREATE INDEX idx_votes_poll ON votes(poll_id, player_id);
