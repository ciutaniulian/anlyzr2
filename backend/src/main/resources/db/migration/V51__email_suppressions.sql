CREATE TABLE email_suppressions (
    id          VARCHAR(36)  NOT NULL PRIMARY KEY,
    email       VARCHAR(255) NOT NULL,
    reason      VARCHAR(50)  NOT NULL,
    source      VARCHAR(100) NOT NULL,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_email_suppressions_email UNIQUE (email)
);

CREATE INDEX idx_email_suppressions_email ON email_suppressions(email);
