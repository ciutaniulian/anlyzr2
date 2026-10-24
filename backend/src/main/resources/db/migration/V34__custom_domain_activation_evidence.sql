-- DNS ownership alone never proves that a customer hostname serves HTTPS.
ALTER TABLE custom_domains ADD COLUMN activation_certificate_arn VARCHAR(512);
ALTER TABLE custom_domains ADD COLUMN activation_listener_rule_arn VARCHAR(512);
ALTER TABLE custom_domains ADD COLUMN activation_https_verified_at TIMESTAMP WITH TIME ZONE;

-- Earlier `verified` rows have no certificate, listener, or HTTPS probe provenance.
UPDATE custom_domains
SET verification_status = 'pending',
    verified_at = NULL,
    error_message = 'HTTPS activation required; verify DNS again after provisioning begins'
WHERE verification_status = 'verified';
