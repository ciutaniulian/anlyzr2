package dev.anlyzr.mcp;

/** Safe client-facing validation error for MCP tool arguments. */
public class McpInvalidParamsException extends IllegalArgumentException {
    public McpInvalidParamsException(String message) {
        super(message);
    }
}
