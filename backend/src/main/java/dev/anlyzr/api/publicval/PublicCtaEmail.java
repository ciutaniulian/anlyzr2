package dev.anlyzr.api.publicval;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.regex.Pattern;

/** Syntax validation only; a submitted address is never treated as verified identity. */
public final class PublicCtaEmail {
    private static final Pattern ADDRESS = Pattern.compile(
            "^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@"
                    + "(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}$");

    private PublicCtaEmail() {}

    public static String normalize(String value) {
        if (value == null || value.isBlank()) return null;
        String email = value.trim();
        if (email.length() > 254 || !ADDRESS.matcher(email).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid email address");
        }
        return email;
    }
}
