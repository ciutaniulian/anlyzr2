package dev.anlyzr.api.auth;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.test.context.ActiveProfiles;
import static org.assertj.core.api.Assertions.assertThat;
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class RefreshTokenBoundaryIntegrationTest {
 @Autowired TestRestTemplate rest;
 @Autowired dev.anlyzr.security.JwtUtil jwt;
 @org.junit.jupiter.api.BeforeEach void setupClient() { rest.getRestTemplate().setRequestFactory(new org.springframework.http.client.JdkClientHttpRequestFactory()); }
 @Test void refreshTokenMustNotAuthorizeOrdinaryApiRoutes() {
  var response = rest.postForEntity("/api/auth/register", new AuthController.RegisterRequest("Probe", "refresh-probe-" + System.nanoTime() + "@example.test", "password123"), AuthController.AuthResponse.class);
  assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
  var headers = new HttpHeaders();
  headers.setBearerAuth(response.getBody().refreshToken());
  var projectList = rest.exchange("/api/projects", HttpMethod.GET, new HttpEntity<>(headers), String.class);
  assertThat(projectList.getStatusCode()).as("A refresh-only credential cannot act as an access credential").isEqualTo(HttpStatus.UNAUTHORIZED);
  headers.setBearerAuth(response.getBody().token());
  assertThat(rest.exchange("/api/projects", HttpMethod.GET, new HttpEntity<>(headers), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
  var renewed=rest.postForEntity("/api/auth/refresh",new AuthController.RefreshRequest(response.getBody().refreshToken()),AuthController.AccessTokenResponse.class);
  assertThat(renewed.getStatusCode()).isEqualTo(HttpStatus.OK);
  headers.setBearerAuth(renewed.getBody().token());
  assertThat(rest.exchange("/api/projects",HttpMethod.GET,new HttpEntity<>(headers),String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
  assertThat(rest.postForEntity("/api/auth/refresh",new AuthController.RefreshRequest(response.getBody().token()),String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
 }
}


