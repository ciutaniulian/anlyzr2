ALTER TABLE projects ADD COLUMN icp_industries_json TEXT;
ALTER TABLE projects ADD COLUMN icp_company_size VARCHAR(255);
ALTER TABLE projects ADD COLUMN icp_geography VARCHAR(255);
ALTER TABLE projects ADD COLUMN icp_revenue_range VARCHAR(255);
ALTER TABLE projects ADD COLUMN icp_technology_signals_json TEXT;
ALTER TABLE projects ADD COLUMN icp_trigger_signals_json TEXT;
ALTER TABLE projects ADD COLUMN icp_likely_pain TEXT;
ALTER TABLE projects ADD COLUMN icp_buyer_role VARCHAR(255);
