-- V11__custom_domains.sql
-- Custom CNAME Domain Verification & Host Routing for Landing Pages
-- Compatible with PostgreSQL (prod) and H2 in PostgreSQL mode (dev/test)

CREATE TABLE IF NOT EXISTS custom_domains (
    id                  VARCHAR(36)  NOT NULL PRIMARY KEY,
    project_id          VARCHAR(36)  NOT NULL,
    landing_page_id     VARCHAR(36),
    domain              VARCHAR(255) NOT NULL UNIQUE,
    verification_status VARCHAR(32)  NOT NULL DEFAULT 'pending',
    verification_token  VARCHAR(128) NOT NULL,
    cname_target        VARCHAR(255) NOT NULL DEFAULT 'domains.analyzr.dev',
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verified_at         TIMESTAMP,
    last_checked_at     TIMESTAMP,
    error_message       TEXT,
    CONSTRAINT fk_custom_domains_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_custom_domains_landing_page FOREIGN KEY (landing_page_id) REFERENCES landing_pages(id) ON DELETE SET NULL
);

-- Indices for rapid lookup during HTTP Host routing and project management
CREATE INDEX IF NOT EXISTS idx_custom_domains_domain ON custom_domains(domain);
CREATE INDEX IF NOT EXISTS idx_custom_domains_project_id ON custom_domains(project_id);
CREATE INDEX IF NOT EXISTS idx_custom_domains_status ON custom_domains(verification_status);

-- Extend public CTA submissions to record custom domain attribution
ALTER TABLE public_cta_submissions ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255);
