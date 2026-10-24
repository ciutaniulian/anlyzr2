package dev.anlyzr.api.subscription;

import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {"anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:credit-concurrency;DB_CLOSE_DELAY=-1;MODE=PostgreSQL"})
@ActiveProfiles("dev")
class CreditConcurrencyIntegrationTest {
    @Autowired ProjectService service;
    @Autowired ProjectRepository projects;
    @Autowired SubscriptionRepository subscriptions;
    @Autowired SubscriptionService credits;
    @Autowired UserRepository users;

    @Test void twoProjectWritesCannotBothSpendTheLastCredit() throws Exception {
        User user = new User();
        user.setName("Credit race"); user.setEmail(java.util.UUID.randomUUID() + "@example.test");
        user.setPassword("unused-test-password"); user.setRole("founder"); users.saveAndFlush(user);
        Subscription sub = new Subscription(); sub.setUserId(user.getId()); sub.setCreditsRemaining(1);
        subscriptions.saveAndFlush(sub);
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Integer> create = () -> {
                start.await();
                try { service.createProject(user.getId(), new ProjectDraftReq("A business", "Teams", "b2b_saas")); return 201; }
                catch (ResponseStatusException failure) { return failure.getStatusCode().value(); }
            };
            var first = pool.submit(create); var second = pool.submit(create); start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 402);
        }
        assertThat(subscriptions.findByUserId(user.getId()).orElseThrow().getCreditsRemaining()).isZero();
        assertThat(projects.findByUserIdOrderByCreatedAtDesc(user.getId())).hasSize(1);
    }

    @Test void dailyResetAndReadsCannotRestoreSpentCredits() throws Exception {
        User user = new User();
        user.setName("Daily credits"); user.setEmail(java.util.UUID.randomUUID() + "@example.test");
        user.setPassword("unused-test-password"); user.setRole("founder"); users.saveAndFlush(user);
        Subscription sub = new Subscription(); sub.setUserId(user.getId()); sub.setCreditsRemaining(0);
        sub.setLastCreditReset(java.time.LocalDate.now(java.time.ZoneOffset.UTC).minusDays(1)); subscriptions.saveAndFlush(sub);
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var read = pool.submit(() -> { start.await(); return credits.getSubscriptionDto(user.getId()); });
            var spend = pool.submit(() -> { start.await(); credits.consumeCredits(user.getId(), 1); return true; });
            start.countDown(); read.get(15, TimeUnit.SECONDS); spend.get(15, TimeUnit.SECONDS);
        }
        assertThat(credits.getSubscriptionDto(user.getId()).creditsRemaining()).isEqualTo(24);
    }
}
