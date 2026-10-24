package dev.anlyzr.controlplane;

public class BoardProviderException extends Exception {
    private final String code;
    public BoardProviderException(String code, String message) { super(message); this.code = code; }
    public String code() { return code; }
}
