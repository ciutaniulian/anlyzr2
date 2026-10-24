-- Preserve earlier migration checksums while updating the product's CNAME target.
ALTER TABLE custom_domains ALTER COLUMN cname_target SET DEFAULT 'domains.anlyzr.dev';
UPDATE custom_domains SET cname_target = 'domains.anlyzr.dev'
WHERE cname_target = 'domains.analyzr.dev';
