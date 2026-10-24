package dev.anlyzr.api.project;
import dev.anlyzr.api.customdomain.*;
import dev.anlyzr.domain.customdomain.*;
import dev.anlyzr.domain.project.*;
import dev.anlyzr.domain.landingpage.*;
import dev.anlyzr.domain.user.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import static org.assertj.core.api.Assertions.assertThat;
@SpringBootTest
@ActiveProfiles("dev")
@Transactional
class CustomDomainReportPrivacyIntegrationTest {
 @Autowired UserRepository users;
 @Autowired ProjectRepository projects;
 @Autowired LandingPageRepository pages;
 @Autowired CustomDomainRepository domains;
 @Autowired CustomDomainService conversions;
 @Autowired ReportShareService shares;
 @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
 @Test void generatedCustomDomainEvidenceMustNotPublishPrivateVisitorEmail() {
  User owner = new User(); owner.setName("Owner"); owner.setEmail("owner-"+System.nanoTime()+"@example.test"); owner.setPassword("hash"); users.saveAndFlush(owner);
  Project project = new Project(); project.setUserId(owner.getId()); project.setName("Test"); project.setOriginalIdea("Idea"); project.setTargetCustomer("Operators"); projects.saveAndFlush(project);
  LandingPage page = new LandingPage(); page.setProjectId(project.getId()); page.setHeadline("Waitlist"); page.setAudience("Operators"); page.setHypothesis("Will users join?"); page.setState("published"); pages.saveAndFlush(page);
  String host="waitlist-"+System.nanoTime()+".example.test";
  CustomDomain domain = new CustomDomain(project.getId(),page.getId(),host); domain.setVerificationStatus("simulated"); domain.setCnameTarget("domains.anlyzr.dev"); domains.saveAndFlush(domain);
  conversions.recordConversion(host,new CustomDomainDtos.CustomDomainConversionReq(host,"private.visitor@example.test","Visitor","join_waitlist",null));
  var link=shares.create(owner.getId(),project.getId());
  assertThat(jdbc.queryForObject("SELECT email FROM public_cta_submissions WHERE page_id = ?",String.class,page.getId())).isEqualTo("private.visitor@example.test");
  assertThat(jdbc.queryForObject("SELECT note FROM sources WHERE project_id = ?",String.class,project.getId())).doesNotContain("private.visitor@example.test");
  assertThat(jdbc.queryForObject("SELECT detail FROM timeline_events WHERE project_id = ?",String.class,project.getId())).doesNotContain("private.visitor@example.test");
  assertThat(shares.read(link.token()).project().toString()).as("The share dialog promises private contacts are excluded").doesNotContain("private.visitor@example.test");
 }
}


