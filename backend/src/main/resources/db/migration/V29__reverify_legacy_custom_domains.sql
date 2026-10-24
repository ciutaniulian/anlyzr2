-- Legacy simulated verification wrote the same status as DNS verification.
-- Its provenance cannot be reconstructed, so require a fresh DNS check.
-- Preserve verification tokens and CNAME targets for owner re-verification.
UPDATE custom_domains
SET verification_status = 'pending',
    verified_at = NULL,
    error_message = 'DNS re-verification required after verification provenance reset'
WHERE verification_status = 'verified';
