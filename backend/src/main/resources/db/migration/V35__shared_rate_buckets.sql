CREATE TABLE shared_rate_locks (id INTEGER PRIMARY KEY);
INSERT INTO shared_rate_locks (id) VALUES
    (0), (1), (2), (3), (4), (5), (6), (7),
    (8), (9), (10), (11), (12), (13), (14), (15);

CREATE TABLE shared_rate_buckets (
    bucket_key VARCHAR(64) PRIMARY KEY,
    tokens DOUBLE PRECISION NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_shared_rate_buckets_updated ON shared_rate_buckets (updated_at);
