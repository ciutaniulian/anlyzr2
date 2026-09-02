package dev.analyzr.common;

import java.util.UUID;

public final class IdGenerator {
    private IdGenerator() {}

    public static String newId() {
        return UUID.randomUUID().toString();
    }

    public static String newId(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }
}
