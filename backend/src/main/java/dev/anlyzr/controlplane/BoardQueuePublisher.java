package dev.anlyzr.controlplane;

/** Dispatch boundary. Queue delivery is advisory because task claiming is durable and idempotent. */
public interface BoardQueuePublisher { void publish(String runId); }
