-- Historically the backend served published_mock pages publicly. Their state was
-- based on a project-wide synthetic flag, not the provenance of page content.
-- Preserve research/source provenance while recording the actual publication state.
UPDATE landing_pages SET state = 'published' WHERE state = 'published_mock';
