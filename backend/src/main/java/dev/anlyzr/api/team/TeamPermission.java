package dev.anlyzr.api.team;

/** Product capabilities; ownership, billing, deletion and public sharing are never delegated. */
public enum TeamPermission {
    PROJECT_READ, PROJECT_WRITE, RESEARCH_RUN, BOARD_RUN, OUTREACH_SEND, TEAM_MANAGE
}
