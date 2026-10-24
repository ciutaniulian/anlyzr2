-- Reserve each outbound provider attempt before network I/O. A reservation is
-- retained even if provider acceptance cannot be confirmed, so the hourly cap
-- counts attempted sends across campaigns and backend tasks.
CREATE TABLE outreach_send_attempts (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    delivery_id VARCHAR(36) NOT NULL,
    project_id VARCHAR(36) NOT NULL,
    reserved_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_outreach_attempt_delivery FOREIGN KEY (delivery_id)
        REFERENCES outreach_delivery_log(id) ON DELETE CASCADE
);

CREATE INDEX idx_outreach_attempt_project_time
    ON outreach_send_attempts (project_id, reserved_at);
