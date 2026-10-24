ALTER TABLE team_invitations DROP CONSTRAINT ck_team_invitation_status;
ALTER TABLE team_invitations ADD CONSTRAINT ck_team_invitation_status
    CHECK (status IN ('pending', 'accepted', 'revoked', 'delivery_failed'));
