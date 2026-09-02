-- Passwordless accounts were only supported by the discontinued demo flow.
-- This intentionally fails rather than silently assigning credentials to any
-- existing passwordless account; operators must complete their reset/migration
-- process before deploying this version.
ALTER TABLE users ALTER COLUMN password SET NOT NULL;
