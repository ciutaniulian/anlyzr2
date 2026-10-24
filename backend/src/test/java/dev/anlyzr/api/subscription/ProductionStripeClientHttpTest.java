package dev.anlyzr.api.subscription;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import dev.anlyzr.config.StripeProperties;
import org.junit.jupiter.api.Test;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class ProductionStripeClientHttpTest {
    @Test void realHttpFormPreservesCustomerAndMetadataAndRejectsMalformedSuccessAndErrors() throws Exception {
        List<String> requests = new CopyOnWriteArrayList<>();
        List<String> auth = new CopyOnWriteArrayList<>();
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/", exchange -> {
            requests.add(exchange.getRequestURI() + " " + URLDecoder.decode(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8), StandardCharsets.UTF_8));
            auth.add(exchange.getRequestHeaders().getFirst("Authorization"));
            int call = calls.getAndIncrement();
            String response = switch (call) {
                case 0 -> "{\"id\":\"cs_local\",\"url\":\"https://checkout.stripe.com/c/local\"}";
                case 1 -> "{\"url\":\"https://billing.stripe.com/local\"}";
                case 2 -> "{}";
                default -> "{\"error\":\"sensitive-provider-payload\"}";
            };
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(call == 3 ? 429 : 200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            StripeProperties props = mock(StripeProperties.class);
            when(props.getApiKey()).thenReturn("sk_test_local_fixture");
            var client = new ProductionStripeClient(props, new ObjectMapper(), HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(1)).build(), URI.create("http://127.0.0.1:" + server.getAddress().getPort()));
            var session = checkout(client);
            assertThat(session.sessionId()).isEqualTo("cs_local");
            assertThat(client.createCustomerPortalSession("cus_existing", "https://app.example.test/billing?a=b&c=d"))
                    .isEqualTo("https://billing.stripe.com/local");
            assertThat(requests.getFirst()).contains("customer_email=buyer+test@example.test", "metadata[userId]=user-1",
                    "subscription_data[metadata][tier]=team", "line_items[0][price]=price_team",
                    "success_url=https://app.example.test/success?session={CHECKOUT_SESSION_ID}");
            assertThat(requests.get(1)).contains("customer=cus_existing", "return_url=https://app.example.test/billing?a=b&c=d");
            assertThat(auth).containsOnly("Bearer sk_test_local_fixture");
            assertThatThrownBy(() -> checkout(client)).isInstanceOf(IllegalStateException.class).hasMessageContaining("missing id");
            assertThatThrownBy(() -> checkout(client)).isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("HTTP 429").hasMessageNotContaining("sensitive-provider-payload");
            assertThat(calls).hasValue(4); // No blind retry of checkout creation after uncertain acceptance.
        } finally { server.stop(0); }
    }

    private StripeClient.CheckoutSession checkout(ProductionStripeClient client) {
        return client.createCheckoutSession("user-1", "buyer+test@example.test", null, "team", "monthly", "price_team",
                "https://app.example.test/success?session={CHECKOUT_SESSION_ID}", "https://app.example.test/cancel");
    }
}
