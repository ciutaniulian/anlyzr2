-- V1__initial_schema.sql
-- Analyzr complete initial database schema
-- Compatible with H2 (dev/test) and PostgreSQL (prod) in PostgreSQL compatibility mode

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE users (
    id          VARCHAR(36)  NOT NULL PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    email       VARCHAR(255) NOT NULL UNIQUE,
    password    VARCHAR(255),
    role        VARCHAR(50)  NOT NULL DEFAULT 'founder',
    avatar_url  VARCHAR(500),
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- SUBSCRIPTIONS
-- ============================================================
CREATE TABLE subscriptions (
    id                 VARCHAR(36)  NOT NULL PRIMARY KEY,
    user_id            VARCHAR(36)  NOT NULL UNIQUE,
    tier               VARCHAR(50)  NOT NULL DEFAULT 'free',
    billing_interval   VARCHAR(20),
    credits_remaining  INTEGER      NOT NULL DEFAULT 25,
    credits_total      INTEGER      NOT NULL DEFAULT 25,
    CONSTRAINT fk_subscription_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- PROJECTS
-- ============================================================
CREATE TABLE projects (
    id                         VARCHAR(36)   NOT NULL PRIMARY KEY,
    user_id                    VARCHAR(36)   NOT NULL,
    name                       VARCHAR(500)  NOT NULL,
    original_idea              TEXT          NOT NULL,
    target_customer            VARCHAR(500)  NOT NULL,
    stage                      VARCHAR(50)   NOT NULL DEFAULT 'idea',
    decision                   VARCHAR(50)   NOT NULL DEFAULT 'research_more',
    recommended_decision       VARCHAR(50),
    user_decision              VARCHAR(50),
    confidence                 INTEGER       NOT NULL DEFAULT 0,
    health                     VARCHAR(50)   NOT NULL DEFAULT 'unknown',
    is_archived                BOOLEAN       NOT NULL DEFAULT FALSE,
    archived_at                TIMESTAMP,
    business_category          VARCHAR(100),
    synthetic                  BOOLEAN       NOT NULL DEFAULT TRUE,
    updated_at                 TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at                 TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verdict_reason             TEXT,
    strongest_support          TEXT,
    strongest_contradiction    TEXT,
    biggest_unknown            TEXT,
    next_recommended_action    TEXT,
    user_verdict_reason          TEXT,
    user_strongest_support       TEXT,
    user_strongest_contradiction TEXT,
    user_biggest_unknown         TEXT,
    user_next_recommended_action TEXT,
    CONSTRAINT fk_project_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_projects_user_id ON projects(user_id);

-- ============================================================
-- HYPOTHESES
-- ============================================================
CREATE TABLE hypotheses (
    id                   VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id           VARCHAR(36)   NOT NULL,
    category             VARCHAR(50)   NOT NULL,
    statement            TEXT          NOT NULL,
    target_customer      VARCHAR(500),
    status               VARCHAR(50)   NOT NULL DEFAULT 'untested',
    confidence           INTEGER       NOT NULL DEFAULT 0,
    unresolved_question  TEXT,
    changed_from_parent  TEXT,
    is_current           BOOLEAN       NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_hypothesis_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_hypotheses_project_id ON hypotheses(project_id);

-- ============================================================
-- SOURCES (for evidence provenance)
-- ============================================================
CREATE TABLE sources (
    id          VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id  VARCHAR(36)   NOT NULL,
    title       VARCHAR(500)  NOT NULL,
    type        VARCHAR(100)  NOT NULL,
    publisher   VARCHAR(500),
    url         VARCHAR(2000),
    status      VARCHAR(50)   NOT NULL DEFAULT 'unverified',
    note        TEXT,
    captured_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_source_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_sources_project_id ON sources(project_id);

-- ============================================================
-- CLAIMS
-- ============================================================
CREATE TABLE claims (
    id              VARCHAR(36)  NOT NULL PRIMARY KEY,
    project_id      VARCHAR(36)  NOT NULL,
    text            TEXT         NOT NULL,
    assumption_type VARCHAR(100) NOT NULL,
    confidence      INTEGER      NOT NULL DEFAULT 0,
    status          VARCHAR(50)  NOT NULL DEFAULT 'unverified',
    CONSTRAINT fk_claim_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_claims_project_id ON claims(project_id);

-- ============================================================
-- EVIDENCE
-- ============================================================
CREATE TABLE evidence (
    id          VARCHAR(36)  NOT NULL PRIMARY KEY,
    project_id  VARCHAR(36)  NOT NULL,
    claim_id    VARCHAR(36),
    source_id   VARCHAR(36),
    summary     TEXT         NOT NULL,
    status      VARCHAR(50)  NOT NULL DEFAULT 'unverified',
    strength    VARCHAR(20)  NOT NULL DEFAULT 'medium',
    dimension   VARCHAR(100) NOT NULL,
    captured_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_evidence_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_evidence_claim FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE SET NULL,
    CONSTRAINT fk_evidence_source FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE SET NULL
);

CREATE INDEX idx_evidence_project_id ON evidence(project_id);

-- ============================================================
-- HYPOTHESIS EVIDENCE LINKS
-- ============================================================
CREATE TABLE hypothesis_evidence_links (
    hypothesis_id  VARCHAR(36)  NOT NULL,
    evidence_id    VARCHAR(36)  NOT NULL,
    relationship   VARCHAR(20)  NOT NULL DEFAULT 'supports',
    PRIMARY KEY (hypothesis_id, evidence_id),
    CONSTRAINT fk_hel_hypothesis FOREIGN KEY (hypothesis_id) REFERENCES hypotheses(id) ON DELETE CASCADE,
    CONSTRAINT fk_hel_evidence FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE
);

-- ============================================================
-- EXPERIMENTS
-- ============================================================
CREATE TABLE experiments (
    id                     VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id             VARCHAR(36)   NOT NULL,
    hypothesis_id          VARCHAR(36),
    type                   VARCHAR(100)  NOT NULL,
    status                 VARCHAR(50)   NOT NULL DEFAULT 'draft',
    hypothesis             TEXT          NOT NULL,
    method                 TEXT          NOT NULL,
    audience               TEXT          NOT NULL,
    expected_outcome       TEXT          NOT NULL,
    actual_outcome         TEXT,
    target_metric_label    VARCHAR(500),
    target_metric_value    VARCHAR(500),
    interpretation         TEXT,
    start_date             TIMESTAMP,
    created_at             TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_experiment_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_experiments_project_id ON experiments(project_id);

CREATE TABLE experiment_evidence_generated (
    experiment_id  VARCHAR(36) NOT NULL,
    evidence_id    VARCHAR(36) NOT NULL,
    PRIMARY KEY (experiment_id, evidence_id),
    CONSTRAINT fk_eeg_experiment FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE CASCADE
);

-- ============================================================
-- BRANCHES
-- ============================================================
CREATE TABLE branches (
    id                       VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id               VARCHAR(36)   NOT NULL,
    parent_branch_id         VARCHAR(36),
    name                     VARCHAR(500)  NOT NULL,
    reason                   TEXT          NOT NULL,
    changed_target_customer  VARCHAR(500),
    changed_value_prop       TEXT,
    unresolved_question      TEXT,
    intended_experiment      TEXT,
    verdict                  VARCHAR(50)   NOT NULL DEFAULT 'research_more',
    status                   VARCHAR(50)   NOT NULL DEFAULT 'active',
    confidence               INTEGER       NOT NULL DEFAULT 0,
    created_at               TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_branch_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_branches_project_id ON branches(project_id);

CREATE TABLE branch_assumptions_changed (
    branch_id  VARCHAR(36)   NOT NULL,
    assumption VARCHAR(1000) NOT NULL,
    CONSTRAINT fk_bac_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
);

-- ============================================================
-- LANDING PAGES
-- ============================================================
CREATE TABLE landing_pages (
    id                    VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id            VARCHAR(36)   NOT NULL,
    hypothesis_id         VARCHAR(36),
    slug                  VARCHAR(200)  UNIQUE,
    hypothesis            TEXT          NOT NULL,
    audience              VARCHAR(500)  NOT NULL,
    headline              VARCHAR(500)  NOT NULL,
    subheadline           TEXT,
    value_proposition     TEXT,
    cta                   VARCHAR(200)  NOT NULL DEFAULT 'Join waitlist',
    trust_disclaimer_text TEXT,
    pricing_signal        VARCHAR(500),
    success_criteria      TEXT,
    state                 VARCHAR(50)   NOT NULL DEFAULT 'draft',
    visitor_count         INTEGER       NOT NULL DEFAULT 0,
    cta_click_count       INTEGER       NOT NULL DEFAULT 0,
    signup_count          INTEGER       NOT NULL DEFAULT 0,
    published_at          TIMESTAMP,
    created_at            TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_lp_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_landing_pages_project_id ON landing_pages(project_id);
CREATE INDEX idx_landing_pages_slug ON landing_pages(slug);

CREATE TABLE landing_page_trust_elements (
    page_id       VARCHAR(36)   NOT NULL,
    trust_element VARCHAR(500)  NOT NULL,
    CONSTRAINT fk_lpte_page FOREIGN KEY (page_id) REFERENCES landing_pages(id) ON DELETE CASCADE
);

CREATE TABLE landing_page_value_prop_bullets (
    page_id VARCHAR(36)   NOT NULL,
    bullet  VARCHAR(1000) NOT NULL,
    CONSTRAINT fk_lpvpb_page FOREIGN KEY (page_id) REFERENCES landing_pages(id) ON DELETE CASCADE
);

-- ============================================================
-- PUBLIC CTA SUBMISSIONS
-- ============================================================
CREATE TABLE public_cta_submissions (
    id          VARCHAR(36)   NOT NULL PRIMARY KEY,
    page_id     VARCHAR(36)   NOT NULL,
    email       VARCHAR(255),
    name        VARCHAR(255),
    action      VARCHAR(200),
    notes       TEXT,
    created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pcs_page FOREIGN KEY (page_id) REFERENCES landing_pages(id) ON DELETE CASCADE
);

-- ============================================================
-- PROSPECTS
-- ============================================================
CREATE TABLE prospects (
    id                  VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id          VARCHAR(36)   NOT NULL,
    company             VARCHAR(500)  NOT NULL,
    website             VARCHAR(2000),
    industry            VARCHAR(200),
    location            VARCHAR(200),
    employee_count      VARCHAR(100),
    fit_score           INTEGER       NOT NULL DEFAULT 0,
    reason_for_fit      TEXT,
    probable_pain       TEXT,
    suggested_buyer     VARCHAR(300),
    state               VARCHAR(50)   NOT NULL DEFAULT 'discovered',
    verification_state  VARCHAR(50)   NOT NULL DEFAULT 'synthetic',
    created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_prospect_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_prospects_project_id ON prospects(project_id);

CREATE TABLE prospect_contacts (
    id           VARCHAR(36)   NOT NULL PRIMARY KEY,
    prospect_id  VARCHAR(36)   NOT NULL,
    name         VARCHAR(300)  NOT NULL,
    role         VARCHAR(300),
    confidence   VARCHAR(20)   NOT NULL DEFAULT 'medium',
    CONSTRAINT fk_pc_prospect FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE
);

-- ============================================================
-- CAMPAIGNS
-- ============================================================
CREATE TABLE campaigns (
    id               VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id       VARCHAR(36)   NOT NULL,
    name             VARCHAR(500)  NOT NULL,
    target           VARCHAR(500),
    pain_hypothesis  TEXT,
    value_prop       TEXT,
    ask              TEXT,
    tone             VARCHAR(50)   NOT NULL DEFAULT 'direct',
    batch_size       INTEGER       NOT NULL DEFAULT 0,
    status           VARCHAR(50)   NOT NULL DEFAULT 'draft',
    created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_campaign_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_campaigns_project_id ON campaigns(project_id);

CREATE TABLE campaign_exclusions (
    campaign_id VARCHAR(36)   NOT NULL,
    exclusion   VARCHAR(500)  NOT NULL,
    CONSTRAINT fk_ce_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);

CREATE TABLE campaign_ready_prospect_ids (
    campaign_id  VARCHAR(36) NOT NULL,
    prospect_id  VARCHAR(36) NOT NULL,
    PRIMARY KEY (campaign_id, prospect_id),
    CONSTRAINT fk_crpi_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);

CREATE TABLE campaign_needs_review_prospect_ids (
    campaign_id  VARCHAR(36) NOT NULL,
    prospect_id  VARCHAR(36) NOT NULL,
    PRIMARY KEY (campaign_id, prospect_id),
    CONSTRAINT fk_cnrpi_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);

CREATE TABLE campaign_rejected_prospect_ids (
    campaign_id  VARCHAR(36) NOT NULL,
    prospect_id  VARCHAR(36) NOT NULL,
    PRIMARY KEY (campaign_id, prospect_id),
    CONSTRAINT fk_crjpi_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);

-- ============================================================
-- OUTREACH MESSAGES
-- ============================================================
CREATE TABLE outreach_messages (
    id           VARCHAR(36)  NOT NULL PRIMARY KEY,
    project_id   VARCHAR(36)  NOT NULL,
    prospect_id  VARCHAR(36)  NOT NULL,
    campaign_id  VARCHAR(36),
    subject      TEXT         NOT NULL,
    body         TEXT         NOT NULL,
    review_state VARCHAR(50)  NOT NULL DEFAULT 'draft',
    risk_reason  TEXT,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_om_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_om_prospect FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE
);

CREATE INDEX idx_outreach_messages_project_id ON outreach_messages(project_id);

-- ============================================================
-- REPLY INSIGHTS
-- ============================================================
CREATE TABLE reply_insights (
    id          VARCHAR(36)  NOT NULL PRIMARY KEY,
    project_id  VARCHAR(36)  NOT NULL,
    label       VARCHAR(100) NOT NULL,
    count       INTEGER      NOT NULL DEFAULT 0,
    evidence_id VARCHAR(36),
    CONSTRAINT fk_ri_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_reply_insights_project_id ON reply_insights(project_id);

-- ============================================================
-- METRICS
-- ============================================================
CREATE TABLE business_metrics (
    id            VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id    VARCHAR(36)   NOT NULL,
    label         VARCHAR(500)  NOT NULL,
    metric_value  VARCHAR(500)  NOT NULL,
    state         VARCHAR(50)   NOT NULL DEFAULT 'unknown',
    UNIQUE (project_id, label),
    CONSTRAINT fk_metric_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_business_metrics_project_id ON business_metrics(project_id);

-- ============================================================
-- TIMELINE EVENTS
-- ============================================================
CREATE TABLE timeline_events (
    id           VARCHAR(36)   NOT NULL PRIMARY KEY,
    project_id   VARCHAR(36)   NOT NULL,
    timestamp    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    label        VARCHAR(500)  NOT NULL,
    detail       TEXT,
    type         VARCHAR(100)  NOT NULL DEFAULT 'project',
    CONSTRAINT fk_te_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_timeline_events_project_id ON timeline_events(project_id);
