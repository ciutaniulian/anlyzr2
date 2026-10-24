package dev.anlyzr.api.outreach;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** Dispatch, edits, and send reservations share the same project lock. */
@Service
public class OutreachQueueIntegrityService {
    private final JdbcTemplate jdbc;
    public OutreachQueueIntegrityService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public void lockProject(String projectId) {
        jdbc.queryForList("SELECT id FROM projects WHERE id = ? FOR UPDATE", String.class, projectId);
    }

    public void requireMessageEditable(String messageId) {
        Long active = jdbc.queryForObject("SELECT COUNT(*) FROM outreach_delivery_log WHERE outreach_message_id = ? AND status IN ('queued','sending','uncertain')", Long.class, messageId);
        if (active != null && active > 0) throw new ResponseStatusException(HttpStatus.CONFLICT,
                "This message has pending delivery. Finish or reconcile it before editing its approved content or review state.");
    }

    public void requireRecipientEditable(String projectId, String prospectId) {
        Long active = jdbc.queryForObject("SELECT COUNT(*) FROM outreach_delivery_log d JOIN outreach_messages m ON m.id = d.outreach_message_id WHERE d.project_id = ? AND m.prospect_id = ? AND d.status IN ('queued','sending','uncertain')", Long.class, projectId, prospectId);
        if (active != null && active > 0) throw new ResponseStatusException(HttpStatus.CONFLICT,
                "This recipient has pending delivery. Finish or reconcile it before changing their email or verification.");
    }
}
