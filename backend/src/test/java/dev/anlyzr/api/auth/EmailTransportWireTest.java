package dev.anlyzr.api.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import dev.anlyzr.config.EmailProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mock.env.MockEnvironment;
import javax.net.ssl.*;
import java.io.*;
import java.net.*;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.nio.file.Files;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmailTransportWireTest {
    @TempDir Path temp;

    @Test void sendgridCarriesResetAndOutreachPayloadWithoutAutomaticTrackingAndPropagatesFailure() throws Exception {
        List<JsonNode> payloads = new CopyOnWriteArrayList<>();
        List<String> auth = new CopyOnWriteArrayList<>();
        AtomicInteger count = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v3/mail/send", exchange -> {
            payloads.add(new ObjectMapper().readTree(exchange.getRequestBody()));
            auth.add(exchange.getRequestHeaders().getFirst("Authorization"));
            int status = count.incrementAndGet() <= 2 ? 202 : 429;
            exchange.sendResponseHeaders(status, -1);
            exchange.close();
        });
        server.start();
        try {
            EmailProperties props = properties("sendgrid");
            when(props.getSendgridApiKey()).thenReturn("test-only-sendgrid-key");
            var service = new SmtpEmailService(props, new MockEnvironment(), HttpClient.newHttpClient(),
                    URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v3/mail/send"));
            service.sendPasswordResetEmail("buyer@example.test", "token", "https://app.example.test/reset?token=one&lang=ro");
            service.sendOutreachEmail("buyer@example.test", "Sender", "Interview", "<p>Can we talk?</p>", "one", "reply+campaign@reply.example.test");
            assertThat(auth).containsOnly("Bearer test-only-sendgrid-key");
            assertThat(payloads).hasSize(2).allSatisfy(payload -> {
                assertThat(payload.at("/personalizations/0/to/0/email").asText()).isEqualTo("buyer@example.test");
                assertThat(payload.at("/tracking_settings/open_tracking/enable").asBoolean()).isFalse();
                assertThat(payload.at("/tracking_settings/click_tracking/enable").asBoolean()).isFalse();
            });
            assertThat(payloads.getFirst().at("/content/0/value").asText()).contains("one&amp;lang=ro");
            assertThat(payloads.get(1).at("/reply_to/email").asText()).isEqualTo("reply+campaign@reply.example.test");
            assertThatThrownBy(() -> service.sendOutreachEmail("buyer@example.test", "Sender", "Failure", "body", "two", null))
                    .isInstanceOf(RuntimeException.class).hasMessage("SENDGRID_OUTREACH_DISPATCH_FAILED");
            assertThat(count).hasValue(3);
        } finally { server.stop(0); }
    }

    @Test void smtpNegotiatesRequiredStartTlsAndCarriesReplyAndBodyOverEncryptedConnection() throws Exception {
        SSLContext tls = testTls();
        try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            var executor = Executors.newSingleThreadExecutor();
            Future<String> received = executor.submit(() -> smtp(server, tls));
            try {
                EmailProperties props = properties("smtp");
                when(props.getHost()).thenReturn("localhost");
                when(props.getPort()).thenReturn(server.getLocalPort());
                when(props.getUsername()).thenReturn("smtp-fixture-user");
                when(props.getPassword()).thenReturn("smtp-fixture-password");
                var service = new SmtpEmailService(props, new MockEnvironment()) {
                    @Override JavaMailSenderImpl newSmtpSender() {
                        JavaMailSenderImpl sender = super.newSmtpSender();
                        sender.getJavaMailProperties().put("mail.smtp.ssl.trust", "localhost");
                        return sender;
                    }
                };
                service.sendOutreachEmail("buyer@example.test", "Sender", "Wire interview", "<p>Encrypted local fixture</p>",
                        "wire-one", "reply+campaign@reply.example.test");
                String message = received.get(15, TimeUnit.SECONDS);
                assertThat(message).contains("Subject: Wire interview", "Reply-To: reply+campaign@reply.example.test",
                        "Encrypted local fixture", "From: Anlyzr <sender@example.test>");
            } finally {
                executor.shutdownNow();
                assertThat(executor.awaitTermination(15, TimeUnit.SECONDS)).isTrue();
            }
        }
    }

    @Test void smtpRefusesPlaintextServerBeforeSendingAnyMessageBody() throws Exception {
        try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            var executor = Executors.newSingleThreadExecutor();
            Future<List<String>> commands = executor.submit(() -> {
                try (Socket socket = server.accept()) {
                    socket.setSoTimeout(5000);
                    var reader = reader(socket);
                    var writer = writer(socket);
                    writer.println("220 local test SMTP");
                    List<String> lines = new ArrayList<>();
                    for (String line; (line = reader.readLine()) != null;) {
                        lines.add(line);
                        writer.println(line.startsWith("EHLO") ? "250 localhost" : "221 Bye");
                        if (line.equals("QUIT")) break;
                    }
                    return lines;
                }
            });
            try {
                EmailProperties props = properties("smtp");
                when(props.getHost()).thenReturn("localhost");
                when(props.getPort()).thenReturn(server.getLocalPort());
                assertThatThrownBy(() -> new SmtpEmailService(props, new MockEnvironment())
                        .sendOutreachEmail("buyer@example.test", "Sender", "No plaintext", "PRIVATE BODY", "plain", null))
                        .isInstanceOf(RuntimeException.class).hasMessage("SMTP_OUTREACH_DISPATCH_FAILED");
                assertThat(commands.get(10, TimeUnit.SECONDS)).noneMatch(line -> line.startsWith("DATA") || line.contains("PRIVATE BODY"));
            } finally { executor.shutdownNow(); }
        }
    }

    private EmailProperties properties(String provider) {
        EmailProperties props = mock(EmailProperties.class);
        when(props.getProvider()).thenReturn(provider);
        when(props.getFromAddress()).thenReturn("sender@example.test");
        when(props.getFromName()).thenReturn("Anlyzr");
        return props;
    }

    private SSLContext testTls() throws Exception {
        Path store = temp.resolve("smtp.p12");
        String keytool = Path.of(System.getProperty("java.home"), "bin", System.getProperty("os.name").startsWith("Windows") ? "keytool.exe" : "keytool").toString();
        Process process = new ProcessBuilder(keytool, "-genkeypair", "-alias", "smtp", "-keyalg", "RSA", "-storetype", "PKCS12",
                "-keystore", store.toString(), "-storepass", "fixture-password", "-keypass", "fixture-password", "-dname", "CN=localhost",
                "-ext", "SAN=dns:localhost", "-validity", "1", "-noprompt").redirectErrorStream(true).start();
        assertThat(process.waitFor(20, TimeUnit.SECONDS)).isTrue();
        assertThat(process.exitValue()).as(new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8)).isZero();
        KeyStore keys = KeyStore.getInstance("PKCS12");
        try (InputStream input = Files.newInputStream(store)) { keys.load(input, "fixture-password".toCharArray()); }
        KeyManagerFactory managers = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        managers.init(keys, "fixture-password".toCharArray());
        SSLContext context = SSLContext.getInstance("TLS");
        context.init(managers.getKeyManagers(), null, null);
        return context;
    }

    private String smtp(ServerSocket server, SSLContext tls) throws Exception {
        try (Socket socket = server.accept()) {
            socket.setSoTimeout(10000);
            var reader = reader(socket);
            var writer = writer(socket);
            writer.println("220 localhost local fixture");
            assertThat(reader.readLine()).startsWith("EHLO");
            writer.println("250-localhost"); writer.println("250 STARTTLS");
            assertThat(reader.readLine()).isEqualTo("STARTTLS");
            writer.println("220 Begin TLS");
            try (SSLSocket encrypted = (SSLSocket) tls.getSocketFactory().createSocket(socket, "localhost", socket.getPort(), false)) {
                encrypted.setUseClientMode(false);
                encrypted.startHandshake();
                reader = reader(encrypted);
                writer = writer(encrypted);
                StringBuilder body = new StringBuilder();
                for (String line; (line = reader.readLine()) != null;) {
                    if (line.startsWith("EHLO")) { writer.println("250-localhost"); writer.println("250 AUTH PLAIN"); }
                    else if (line.startsWith("AUTH PLAIN ")) {
                        assertThat(new String(java.util.Base64.getDecoder().decode(line.substring(11)), StandardCharsets.UTF_8))
                                .endsWith("\0smtp-fixture-user\0smtp-fixture-password");
                        writer.println("235 Authenticated");
                    }
                    else if (line.startsWith("MAIL FROM:") || line.startsWith("RCPT TO:")) writer.println("250 OK");
                    else if (line.equals("DATA")) {
                        writer.println("354 End with dot");
                        while (!(line = reader.readLine()).equals(".")) body.append(line).append('\n');
                        writer.println("250 Accepted");
                    } else if (line.equals("QUIT")) { writer.println("221 Bye"); break; }
                    else writer.println("250 OK");
                }
                return body.toString();
            }
        }
    }

    private BufferedReader reader(Socket socket) throws IOException { return new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8)); }
    private PrintWriter writer(Socket socket) throws IOException { return new PrintWriter(new OutputStreamWriter(socket.getOutputStream(), StandardCharsets.UTF_8), true); }
}
