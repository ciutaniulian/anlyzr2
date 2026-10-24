package dev.anlyzr.security;

public record AuthenticatedUser(String userId, String email, String role) {}
