CREATE TABLE team_memberships (
    id VARCHAR(36) PRIMARY KEY,
    owner_user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    member_user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_team_member_owner UNIQUE (owner_user_id, member_user_id),
    CONSTRAINT ck_team_not_self CHECK (owner_user_id <> member_user_id)
);
CREATE INDEX idx_team_memberships_member ON team_memberships(member_user_id);

CREATE TABLE team_invitations (
    id VARCHAR(36) PRIMARY KEY,
    owner_user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    accepted_at TIMESTAMP,
    CONSTRAINT ck_team_invitation_status CHECK (status IN ('pending', 'accepted', 'revoked'))
);
CREATE INDEX idx_team_invitations_owner_status ON team_invitations(owner_user_id, status);
CREATE INDEX idx_team_invitations_email_status ON team_invitations(email, status);
