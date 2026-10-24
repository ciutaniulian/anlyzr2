package dev.anlyzr.api.team;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.domain.user.*;
import dev.anlyzr.domain.subscription.*;
import jakarta.persistence.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
@SpringBootTest
@ActiveProfiles("dev")
class TeamInvitationConcurrencyIntegrationTest {
 @Autowired TeamService teams;
 @Autowired UserRepository users;
 @Autowired SubscriptionRepository subscriptions;
 @Autowired TeamMembershipRepository members;
 @Autowired EntityManager em;
 @Autowired PlatformTransactionManager tx;
 @SpyBean TeamInvitationRepository invitations;
 @MockBean EmailService email;
 @Test void activeInvitationCanBeAcceptedButAnExpiredOneCannot() {
  User owner=user(); User active=user(); User expired=user();
  Subscription plan=new Subscription(); plan.setUserId(owner.getId()); plan.setTier("team"); subscriptions.saveAndFlush(plan);
  teams.invite(owner.getId(),active.getEmail());
  var activeUrl=org.mockito.ArgumentCaptor.forClass(String.class);
  verify(email).sendTeamInvitationEmail(eq(active.getEmail()),eq(owner.getName()),activeUrl.capture());
  teams.accept(active.getId(),activeUrl.getValue().split("token=")[1]);
  assertThat(members.findByOwnerUserIdAndMemberUserId(owner.getId(),active.getId())).isPresent();
  var expiredInvite=teams.invite(owner.getId(),expired.getEmail());
  var expiredUrl=org.mockito.ArgumentCaptor.forClass(String.class);
  verify(email).sendTeamInvitationEmail(eq(expired.getEmail()),eq(owner.getName()),expiredUrl.capture());
  new TransactionTemplate(tx).executeWithoutResult(status -> invitations.findById(expiredInvite.id()).orElseThrow().setExpiresAt(java.time.Instant.now().minusSeconds(1)));
  org.assertj.core.api.Assertions.assertThatThrownBy(() -> teams.accept(expired.getId(),expiredUrl.getValue().split("token=")[1]))
          .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
  assertThat(members.findByOwnerUserIdAndMemberUserId(owner.getId(),expired.getId())).isEmpty();
 }
 @Test void committedRevocationMustWinOverAnAcceptWaitingOnOwnerLock() throws Exception {
  User owner=user(); User member=user();
  Subscription plan=new Subscription(); plan.setUserId(owner.getId()); plan.setTier("team"); subscriptions.saveAndFlush(plan);
  var invite=teams.invite(owner.getId(),member.getEmail());
  var url=org.mockito.ArgumentCaptor.forClass(String.class);
  verify(email).sendTeamInvitationEmail(eq(member.getEmail()),eq(owner.getName()),url.capture());
  String token=url.getValue().split("token=")[1];
  CountDownLatch read=new CountDownLatch(1);
  doAnswer(call -> { Object result=em.createQuery("select t from TeamInvitation t where t.tokenHash = :hash", TeamInvitation.class).setParameter("hash", call.getArgument(0)).getResultStream().findFirst(); read.countDown(); return result; }).when(invitations).findByTokenHash(anyString());
  ExecutorService executor=Executors.newSingleThreadExecutor();
  java.util.concurrent.atomic.AtomicReference<Future<?>> accept=new java.util.concurrent.atomic.AtomicReference<>();
  try {
   new TransactionTemplate(tx).executeWithoutResult(status -> {
    em.find(User.class,owner.getId(),LockModeType.PESSIMISTIC_WRITE);
    accept.set(executor.submit(() -> { try { teams.accept(member.getId(),token); } catch(org.springframework.web.server.ResponseStatusException expected) {} }));
    try { assertThat(read.await(5,TimeUnit.SECONDS)).isTrue(); } catch(InterruptedException failure) { throw new RuntimeException(failure); }
    teams.revokeInvitation(owner.getId(),invite.id());
   });
   accept.get().get(10,TimeUnit.SECONDS);
   assertThat(members.findByOwnerUserIdAndMemberUserId(owner.getId(),member.getId())).as("Accept loaded before the lock must see committed revoked status").isEmpty();
  } finally { executor.shutdownNow(); }
 }
 private User user() { User u=new User();u.setName("Probe");u.setEmail("race-"+System.nanoTime()+"@example.test");u.setPassword("hash");return users.saveAndFlush(u); }
}


