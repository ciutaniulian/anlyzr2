CREATE TABLE team_roles (
    id VARCHAR(36) PRIMARY KEY,
    owner_user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    permissions VARCHAR(255) NOT NULL,
    CONSTRAINT uq_team_role_name UNIQUE (owner_user_id, name)
);
ALTER TABLE team_memberships ADD COLUMN role_key VARCHAR(36) NOT NULL DEFAULT 'member';
ALTER TABLE team_invitations ADD COLUMN role_key VARCHAR(36) NOT NULL DEFAULT 'member';
CREATE INDEX idx_team_roles_owner ON team_roles(owner_user_id);
