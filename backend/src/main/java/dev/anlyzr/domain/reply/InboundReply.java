package dev.anlyzr.domain.reply;

import jakarta.persistence.*;

@Entity
@Table(name = "inbound_replies")
public class InboundReply {
    @Id
    @Column(length = 64)
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(name = "campaign_id", nullable = false)
    private String campaignId;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getCampaignId() { return campaignId; }
    public void setCampaignId(String campaignId) { this.campaignId = campaignId; }
}
