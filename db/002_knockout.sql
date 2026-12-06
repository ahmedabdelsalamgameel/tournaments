-- Knockout support: bracket order and penalty-shootout winner
ALTER TABLE matches ADD COLUMN bracket_pos INT;
ALTER TABLE matches ADD COLUMN penalty_winner_id UUID REFERENCES teams(id);
