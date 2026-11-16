package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OpenAiBoardTaskProviderTest {
    @Test void rateLimitUsesFallbackWithActualRequestContractButUnauthorizedDoesNotRetry() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        var requests = new java.util.concurrent.CopyOnWriteArrayList<com.fasterxml.jackson.databind.JsonNode>();
        var auth = new java.util.concurrent.CopyOnWriteArrayList<String>();
        HttpServer server = HttpServer.create(new InetSocketAddress(0), 0);
        server.createContext("/chat", exchange -> {
            requests.add(new ObjectMapper().readTree(exchange.getRequestBody()));
            auth.add(exchange.getRequestHeaders().getFirst("Authorization"));
            int call = calls.getAndIncrement();
            int status = call == 0 ? 429 : call == 1 ? 200 : 401;
            byte[] body = new ObjectMapper().writeValueAsBytes(Map.of("choices", List.of(Map.of("message", Map.of("content", "{\"summary\":\"Structured output\"}"))), "usage", Map.of("prompt_tokens", 7, "completion_tokens", 11)));
            exchange.sendResponseHeaders(status, body.length);
            exchange.getResponseBody().write(body); exchange.close();
        });
        server.start();
        try {
            var provider = new OpenAiBoardTaskProvider(new ObjectMapper());
            set(provider, "apiKey", "fixture-key"); set(provider, "model", "primary");
            set(provider, "fallbackModels", "fallback"); set(provider, "maxResponseBytes", 10_000);
            set(provider, "baseUrl", "http://127.0.0.1:" + server.getAddress().getPort() + "/chat");
            var context = new BoardTaskProvider.TaskContext("explore_pivot_options", "Romania only", 2, 3,
                    List.of(new BoardTaskProvider.Conclusion("prosecutor", 2, "Buyer budget is unknown", List.of("Specific objection"))));
            var output = provider.execute("judge", "An idea", "A customer", context);
            assertThat(output.usage().inputTokens()).isEqualTo(7);
            assertThat(output.usage().outputTokens()).isEqualTo(11);
            assertThat(requests).extracting(request -> request.path("model").asText()).containsExactly("primary", "fallback");
            assertThat(requests.getFirst().at("/response_format/type").asText()).isEqualTo("json_object");
            assertThat(requests.getFirst().at("/messages/1/content").asText())
                    .contains("An idea", "A customer", "Romania only", "Buyer budget is unknown", "Specific objection", "alternative buyers")
                    .contains("Role mandate: " + BoardTaskProvider.roleDirective("judge"));
            assertThat(auth).containsOnly("Bearer fixture-key");
            assertThatThrownBy(() -> provider.execute("judge", "Idea", "Customer"))
                    .isInstanceOfSatisfying(BoardProviderException.class, failure -> assertThat(failure.code()).isEqualTo("provider_error"));
            assertThat(calls).hasValue(3);
        } finally { server.stop(0); }
    }
    @Test void rejectsCorruptPrimaryOutputAndUsesConfiguredFallbackModel() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress(0), 0);
        server.createContext("/v1/chat/completions", exchange -> {
            String content = calls.getAndIncrement() == 0 ? "{\"summary\":\"\"}" : "{\"summary\":\"Fallback result is structured and safe.\"}";
            byte[] body = new ObjectMapper().writeValueAsBytes(Map.of("choices", List.of(Map.of("message", Map.of("content", content))), "usage", Map.of("prompt_tokens", 3, "completion_tokens", 5)));
            exchange.getResponseHeaders().add("Content-Type", "application/json"); exchange.sendResponseHeaders(200, body.length); exchange.getResponseBody().write(body); exchange.close();
        });
        server.start();
        try {
            OpenAiBoardTaskProvider provider = new OpenAiBoardTaskProvider(new ObjectMapper());
            set(provider, "apiKey", "test-key"); set(provider, "model", "primary"); set(provider, "fallbackModels", "fallback"); set(provider, "maxResponseBytes", 10_000); set(provider, "baseUrl", "http://127.0.0.1:" + server.getAddress().getPort() + "/v1/chat/completions");
            BoardTaskProvider.ProviderResult result = provider.execute("judge", "Idea", "Customer");
            assertThat(result.result().summary()).contains("Fallback result"); assertThat(calls.get()).isEqualTo(2);
        } finally { server.stop(0); }
    }

    @Test void outboundPromptIncludesRoleMandateDirective() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress(0), 0);
        var requests = new java.util.concurrent.CopyOnWriteArrayList<com.fasterxml.jackson.databind.JsonNode>();
        server.createContext("/chat", exchange -> {
            requests.add(new ObjectMapper().readTree(exchange.getRequestBody()));
            byte[] body = new ObjectMapper().writeValueAsBytes(Map.of("choices", List.of(Map.of("message", Map.of("content", "{\"summary\":\"Output\"}"))), "usage", Map.of("prompt_tokens", 5, "completion_tokens", 5)));
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body); exchange.close();
        });
        server.start();
        try {
            var provider = new OpenAiBoardTaskProvider(new ObjectMapper());
            set(provider, "apiKey", "test-key"); set(provider, "model", "primary"); set(provider, "maxResponseBytes", 10_000);
            set(provider, "baseUrl", "http://127.0.0.1:" + server.getAddress().getPort() + "/chat");
            provider.execute("economics_investigator", "Idea", "Customer");
            assertThat(requests.getFirst().at("/messages/1/content").asText())
                    .contains("Role mandate: " + BoardTaskProvider.roleDirective("economics_investigator"));
        } finally { server.stop(0); }
    }

    private static void set(Object target, String field, Object value) throws ReflectiveOperationException { Field declared = target.getClass().getDeclaredField(field); declared.setAccessible(true); declared.set(target, value); }
}
