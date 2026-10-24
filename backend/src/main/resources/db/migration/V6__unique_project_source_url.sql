-- A URL is one independent source within a project, regardless of how many agents cite it.
CREATE UNIQUE INDEX uq_sources_project_url ON sources(project_id, url);
