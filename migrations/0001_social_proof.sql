CREATE TABLE IF NOT EXISTS movie_social_daily (
  tmdb_id INTEGER NOT NULL,
  bucket_date TEXT NOT NULL,
  locked_in_count INTEGER NOT NULL DEFAULT 0,
  saved_count INTEGER NOT NULL DEFAULT 0,
  spot_on_count INTEGER NOT NULL DEFAULT 0,
  miss_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (tmdb_id, bucket_date)
);

CREATE INDEX IF NOT EXISTS idx_movie_social_daily_bucket
  ON movie_social_daily (bucket_date);

CREATE TABLE IF NOT EXISTS social_proof_dedup (
  dedup_key TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_social_proof_dedup_expires
  ON social_proof_dedup (expires_at);
