package dev.anlyzr.controlplane;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.experiment.*;
import dev.anlyzr.domain.hypothesis.*;
import dev.anlyzr.domain.project.*;
import dev.anlyzr.domain.outreach.*;
import dev.anlyzr.domain.campaign.*;
import dev.anlyzr.domain.prospect.*;
import dev.anlyzr.api.outreach.*;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.config.EmailProperties;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
class WorkflowIntegrityRegressionTest {
 @Test void ledgerFailureDoesNotRequeueAlreadyCompletedTask() throws Exception {
  var projects=mock(ProjectRepository.class); var runs=mock(ValidationRunRepository.class); var tasks=mock(AgentTaskRepository.class); var artifacts=mock(RunArtifactRepository.class);
  var board=spy(new ValidationBoardService(projects,runs,tasks,mock(TaskDependencyRepository.class),artifacts,mock(ValidationBoardArgumentRepository.class),mock(RunEventRepository.class),mock(ClaimRepository.class),mock(EvidenceRepository.class),mock(SourceRepository.class),mock(HypothesisRepository.class),mock(ExperimentRepository.class),new ObjectMapper()));
  ValidationRun run=new ValidationRun(); run.setProjectId("p");run.setStatus("running");set(run,"id","r");
  AgentTask task=new AgentTask();set(task,"id","t");task.setRunId("r");task.setRole("problem_investigator");task.setStatus("running");task.setAttemptCount(1);task.setMaxAttempts(2);
  var item=new ValidationBoardService.WorkerTask(run,task);
  when(runs.findById("r")).thenReturn(Optional.of(run));when(tasks.findByIdForUpdate("t")).thenReturn(Optional.of(task));when(tasks.findByRunIdOrderById("r")).thenReturn(List.of(task));
  doReturn(Optional.of(item)).when(board).claimNextForWorker();
  Project project=new Project();project.setOriginalIdea("idea");project.setTargetCustomer("buyer");when(projects.findById("p")).thenReturn(Optional.of(project));
  var result=new ValidationBoardService.Result("result",null,null,null,null,null);var usage=new ValidationBoardService.Usage(1,2,3);
  var provider=mock(BoardTaskProvider.class);when(provider.execute(any(),any(),any(),any())).thenReturn(new BoardTaskProvider.ProviderResult(result,usage));
  var ledger=mock(BoardUsageLedger.class);doThrow(new org.springframework.dao.TransientDataAccessResourceException("ledger unavailable")).when(ledger).record(item,usage);
  assertThat(new ValidationBoardWorker(board,provider,ledger).processOne()).isTrue();
  assertThat(task.getStatus()).isEqualTo("completed");assertThat(run.getStatus()).isEqualTo("completed");verify(artifacts).save(any());
  board.failWorkerTask(item,"late_failure","late");assertThat(task.getStatus()).isEqualTo("completed");verify(artifacts).save(any());
 }
 @Test void queuedDeliveryUsesOnlyApprovedSnapshot() {
  var email=mock(EmailService.class);var props=mock(EmailProperties.class);var campaigns=mock(CampaignRepository.class);var messages=mock(OutreachMessageRepository.class);var deliveries=mock(DeliveryLogRepository.class);var prospects=mock(ProspectRepository.class);var events=mock(org.springframework.context.ApplicationEventPublisher.class);var attempts=mock(OutreachDeliveryAttemptService.class);
  var dispatcher=new CampaignDispatcherService(email,props,campaigns,messages,deliveries,prospects,events,attempts);
  Campaign campaign=new Campaign();campaign.setId("c");campaign.setProjectId("p");campaign.setStatus("approved");when(campaigns.findById("c")).thenReturn(Optional.of(campaign));
  OutreachMessage message=new OutreachMessage();message.setId("m");message.setProjectId("p");message.setCampaignId("c");message.setProspectId("prospect");message.setReviewState("approved");message.setSubject("Approved subject");message.setBody("Approved body");when(messages.findByProjectIdAndCampaignId("p","c")).thenReturn(List.of(message));when(messages.findById("m")).thenReturn(Optional.of(message));
  Prospect prospect=new Prospect();prospect.setProjectId("p");prospect.setRecipientEmail("buyer@example.test");prospect.setVerificationState("verified");when(prospects.findById("prospect")).thenReturn(Optional.of(prospect));
  final DeliveryLog[] queued=new DeliveryLog[1];when(deliveries.save(any())).thenAnswer(i->{DeliveryLog d=i.getArgument(0);d.setId("d");queued[0]=d;return d;});
  dispatcher.dispatch("p","c");message.setReviewState("rejected");message.setSubject("Unapproved subject");message.setBody("Unapproved body");
  when(deliveries.findQueuedIdsByCampaignId("c")).thenReturn(List.of("d"));when(deliveries.findById("d")).thenReturn(Optional.of(queued[0]));when(props.getOutreachRateLimitPerHour()).thenReturn(1);when(attempts.claim("p","d",1)).thenReturn(1);
  dispatcher.sendBatch("p","c");verify(email).sendOutreachEmail(eq("buyer@example.test"),any(),eq("Approved subject"),contains("Approved body"),any(),any());verify(attempts).sent("d",1);
 }
 private static void set(Object o,String name,Object value){try{var f=o.getClass().getDeclaredField(name);f.setAccessible(true);f.set(o,value);}catch(Exception e){throw new RuntimeException(e);}}
}


