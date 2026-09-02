package dev.analyzr.security;

public record AuthenticatedUser(String userId, String email, String role) {}
