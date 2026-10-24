# Customer custom domain activation (production operator)

This runbook activates one **subdomain** on the existing Copilot frontend ALB. Use a separate CloudFormation stack per hostname from [`infra/custom-domain-activation.yml`](../infra/custom-domain-activation.yml). The template adds one ACM certificate to the existing HTTPS listener and one exact host-header rule that forwards to the **frontend** target group. It does not create an ALB, listener, target group, DNS record, or certificate. Do not place it under `copilot/environments/addons/`: that directory is deployed once per environment, whereas this stack is deployed once per customer hostname.

The application moves DNS-verified records to `pending_activation`. Production routing requires `verification_status = 'verified'` plus a certificate ARN, listener rule ARN, and HTTPS probe timestamp. DNS ownership and a successful frontend HTML response alone do not activate the backend route. The frontend Nginx proxies `/api/*` with the original Host header, so the post-activation API probe checks the full path.

## Preconditions and inventory

Use an operator identity authorized for ACM, ELBv2, CloudFormation, and a tightly scoped database activation role. Record the AWS account, Region, customer hostname, domain row ID, project ID, chosen stack name, certificate ARN, HTTPS listener ARN, frontend target group ARN, priority, and change ticket. Keep this record outside the customer-facing app. Use the same account and Region as the Copilot frontend ALB. Do not proceed if the hostname is already assigned to another customer or a different ALB route.

1. Have the customer create the domain in Anlyzr and run **Verify DNS** after publishing either the expected traffic CNAME or the `_anlyzr-challenge` TXT shown by the app. Confirm the exact database row is `pending_activation` and its `cname_target` is the intended frontend hostname. Confirm the intended landing page exists and is publishable. A `simulated`, `pending`, `failed`, `provisioning`, or already `verified` row is not eligible for this procedure.
2. Require a non-apex hostname such as `validate.customer.example`. The traffic DNS record must be a CNAME from that exact hostname to the row's `cname_target` (the Copilot frontend hostname), with no scheme or path. The ACM validation CNAME is a **different** record; retain it for certificate renewal. Check both from public DNS, including the authoritative DNS provider when propagation is uncertain.
3. Discover the Copilot frontend ALB from `copilot svc show --name frontend --env prod` and ELBv2, then identify its **HTTPS** listener and the target group used by the frontend service. Inspect their ARNs and tags; do not infer them from a naming pattern or select the backend target group. Read current listener certificates and rules, and reserve an unused integer priority. A listener cannot have two rules at the same priority. Check for an earlier wildcard or host rule that would intercept this hostname. Save the pre-change `describe-listeners`, `describe-listener-certificates`, and `describe-rules` output for reconciliation.

Example read-only discovery (select the correct ALB from the returned account inventory):

```powershell
$Region = 'eu-central-1' # replace with the deployed Region
aws elbv2 describe-load-balancers --region $Region --query 'LoadBalancers[].[LoadBalancerArn,DNSName]' --output table
$AlbArn = '<confirmed frontend ALB ARN>'
aws elbv2 describe-listeners --region $Region --load-balancer-arn $AlbArn --output json
$ListenerArn = '<confirmed HTTPS listener ARN>'
aws elbv2 describe-target-groups --region $Region --load-balancer-arn $AlbArn --output json
aws elbv2 describe-listener-certificates --region $Region --listener-arn $ListenerArn --output json
aws elbv2 describe-rules --region $Region --listener-arn $ListenerArn --output json
```

## 1. Issue and validate the certificate

Request a public ACM certificate for the exact hostname in the ALB Region. Publish the CNAME returned by `describe-certificate` under `DomainValidationOptions[].ResourceRecord`; it is **not** the traffic CNAME. Wait for `ISSUED`, verify that the certificate covers the hostname, and keep the validation CNAME in DNS for managed renewal. An unissued or wrong-Region certificate cannot be attached to this listener.

```powershell
$Domain = 'validate.customer.example'
$CertificateArn = aws acm request-certificate --region $Region --domain-name $Domain --validation-method DNS --query CertificateArn --output text
aws acm describe-certificate --region $Region --certificate-arn $CertificateArn --query 'Certificate.DomainValidationOptions[].ResourceRecord' --output table
# After the customer publishes the exact validation CNAME:
aws acm wait certificate-validated --region $Region --certificate-arn $CertificateArn
aws acm describe-certificate --region $Region --certificate-arn $CertificateArn --query 'Certificate.[Status,DomainName,SubjectAlternativeNames]' --output json
Resolve-DnsName -Name $Domain -Type CNAME
```

Check that the last CNAME resolves to the row's `cname_target`. A TXT ownership challenge can put the row in `pending_activation`, but it does not replace the traffic CNAME or the ACM validation CNAME. Ask the customer to correct DNS before continuing.

## 2. Deploy the per-domain add-on

First reserve the row for this operator change. This prevents an owner from deleting or rechecking the domain while listener resources are being created. Run in a restricted PostgreSQL session and require exactly one updated row:

```sql
BEGIN;
DO $$
DECLARE affected integer;
BEGIN
  UPDATE custom_domains
  SET verification_status = 'provisioning',
      error_message = 'HTTPS certificate and routing activation in progress'
  WHERE id = '<domain-row-id>' AND domain = '<customer-hostname>'
    AND verification_status = 'pending_activation'
    AND activation_certificate_arn IS NULL
    AND activation_listener_rule_arn IS NULL;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN
    RAISE EXCEPTION 'Expected one pending activation row, updated %', affected;
  END IF;
END $$;
COMMIT;
```

Use a stable, unique stack name recorded with the domain row. Set `FrontendTargetGroupArn` to the group identified above. Pick a priority after inspecting *all* rules on the HTTPS listener; lower numbers run first. Review the CloudFormation change set in the appropriate AWS account before execution under the site's normal change process. Then deploy and wait for `CREATE_COMPLETE` or `UPDATE_COMPLETE`; if the stack rolls back, remove the failed stack and release the row back to `pending_activation` using the pre-activation rollback below.

```powershell
$FrontendTargetGroupArn = '<confirmed frontend target group ARN>'
$Priority = 200 # replace with a currently unused priority on this listener
$Stack = 'anlyzr-prod-domain-<stable-domain-id>'
aws cloudformation deploy --region $Region --stack-name $Stack --template-file infra/custom-domain-activation.yml --parameter-overrides "DomainName=$Domain" "CertificateArn=$CertificateArn" "HttpsListenerArn=$ListenerArn" "FrontendTargetGroupArn=$FrontendTargetGroupArn" "RulePriority=$Priority"
aws cloudformation describe-stacks --region $Region --stack-name $Stack --query 'Stacks[0].[StackStatus,Outputs]' --output json
aws elbv2 describe-rules --region $Region --listener-arn $ListenerArn --output json
```

Save the stack's `ListenerRuleArn` output. Confirm that ARN belongs to this listener, has exactly this hostname as its host-header condition, uses the selected priority, and forwards to the frontend target group. Confirm the certificate is on this listener's certificate list. The stack output is the provenance to store in the database; a stack's `CREATE_COMPLETE` status alone does not prove public HTTPS works.

## 3. Probe public HTTPS, then activate the row

From a machine outside the AWS VPC and outside an internal DNS override, fetch `https://<customer hostname>/` with normal certificate verification. Do not use `-k`, a manually set Host header, or `--resolve`. Require exit code zero, HTTP 200, `text/html`, a frontend HTML shell, and a certificate whose SAN covers the hostname. If the result is a redirect or error, investigate it rather than accepting it as proof. This tests public DNS, SNI/TLS, the listener, and frontend delivery. It does **not** establish that the backend domain route is active; that is tested next.

```powershell
$ProbeFile = Join-Path $env:TEMP 'anlyzr-domain-probe.html'
curl.exe --fail --show-error --silent --output $ProbeFile --write-out '%{http_code} %{content_type} %{ssl_verify_result}\n' "https://$Domain/"
Select-String -Path $ProbeFile -Pattern '<div id="root"></div>'
```

The operator must inspect the HTTP result and HTML, and record the UTC probe time, location, and certificate identity in the change record. If the DNS answer still points elsewhere, a successful result cannot be attributed to this stack. Recheck public DNS and the listener rule before writing the database evidence.

Connect through the approved private database access path with a role allowed to update only the required `custom_domains` row. Never paste production credentials into a command line, log, or ticket. Run the following transaction in an interactive PostgreSQL session, replacing all placeholders with the recorded values. Enable stop-on-error in the client (`\set ON_ERROR_STOP on` in `psql`), so an exception cannot be followed by the commit command. Check the locked `SELECT` row before running the `DO` block. The block raises an error and aborts the transaction unless **exactly one row updates**; then review the result before committing. The `WHERE` clause prevents activation if the domain was deleted, reverified into another status, or already has different evidence.

```sql
BEGIN;
SELECT id, project_id, domain, verification_status, cname_target,
       activation_certificate_arn, activation_listener_rule_arn,
       activation_https_verified_at
FROM custom_domains
WHERE id = '<domain-row-id>' AND domain = '<customer-hostname>'
FOR UPDATE;

DO $$
DECLARE affected integer;
BEGIN
  UPDATE custom_domains
  SET verification_status = 'verified',
      verified_at = clock_timestamp(),
      activation_certificate_arn = '<issued-certificate-arn>',
      activation_listener_rule_arn = '<stack-listener-rule-arn>',
      activation_https_verified_at = '<probe-UTC-time-with-offset>'::timestamptz,
      error_message = NULL
  WHERE id = '<domain-row-id>'
    AND domain = '<customer-hostname>'
    AND verification_status = 'provisioning'
    AND activation_certificate_arn IS NULL
    AND activation_listener_rule_arn IS NULL
    AND activation_https_verified_at IS NULL;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN
    RAISE EXCEPTION 'Expected one pending activation row, updated %', affected;
  END IF;
END $$;

SELECT id, domain, verification_status, activation_certificate_arn,
       activation_listener_rule_arn, activation_https_verified_at
FROM custom_domains WHERE id = '<domain-row-id>';
-- COMMIT only after checking the expected row and the external probe; ROLLBACK otherwise.
COMMIT;
```

`activation_https_verified_at` records the actual external probe time. `verified_at` records the DB activation time. This is a restricted manual activation step because the application has no operator activation endpoint. Use a database role or controlled procedure scoped to this change, not the application's broad connection role. Owners receive 409 if they try to delete or recheck a `provisioning` domain.

## 4. Verify the public route

From the same external network, request `https://<customer hostname>/api/public/custom-domain/resolve` without a `domain` query override. Require HTTP 200 and a JSON `page` and `projectName` belonging to the intended customer. Then open the hostname in a browser and confirm the intended public landing page renders. A pre-activation or missing-page response should be 404; do not count the frontend HTML probe as a substitute for this check.

```powershell
curl.exe --fail --show-error --silent --include "https://$Domain/api/public/custom-domain/resolve"
```

Record the response status, selected page ID, certificate ARN, listener rule ARN, and verification time. Do not store page content or customer personal data in the change record.

## Rollback, deletion, and drift

If the post-activation probe fails, first change the exact row to `provisioning` in a transaction so the backend stops routing it while the owner cannot delete it. Keep the certificate and rule evidence on the row until the per-domain stack is gone. Match the recorded rule ARN and domain to avoid changing another activation. Confirm exactly one updated row before commit. If no row matches, stop and reconcile manually. On a failure before DB activation, delete only this newly created stack if it is safe to do so, confirm its resources are gone, then release the reserved row:

```sql
BEGIN;
UPDATE custom_domains
SET verification_status = 'pending_activation',
    error_message = 'HTTPS activation stopped; operator review required'
WHERE id = '<domain-row-id>' AND domain = '<customer-hostname>'
  AND verification_status = 'provisioning'
  AND activation_certificate_arn IS NULL
  AND activation_listener_rule_arn IS NULL;
-- Require exactly one updated row before COMMIT; otherwise ROLLBACK and investigate.
COMMIT;
```

```sql
BEGIN;
DO $$
DECLARE affected integer;
BEGIN
  UPDATE custom_domains
  SET verification_status = 'provisioning',
      error_message = 'HTTPS activation being removed; operator review required'
  WHERE id = '<domain-row-id>'
    AND domain = '<customer-hostname>'
    AND verification_status = 'verified'
    AND activation_listener_rule_arn = '<recorded-listener-rule-arn>';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN
    RAISE EXCEPTION 'Expected one active domain row, updated %', affected;
  END IF;
END $$;
SELECT id, domain, verification_status FROM custom_domains WHERE id = '<domain-row-id>';
-- COMMIT only after checking the expected row; ROLLBACK otherwise.
COMMIT;
```

After DB deactivation, `aws cloudformation delete-stack --region $Region --stack-name $Stack`, then `aws cloudformation wait stack-delete-complete --region $Region --stack-name $Stack`. Confirm the recorded rule and added certificate are gone. If deletion fails, leave the row in `provisioning` with its evidence and reconcile manually. Only after confirming removal, release the row with this guarded transaction:

```sql
BEGIN;
DO $$
DECLARE affected integer;
BEGIN
  UPDATE custom_domains
  SET verification_status = 'pending_activation',
      verified_at = NULL,
      activation_certificate_arn = NULL,
      activation_listener_rule_arn = NULL,
      activation_https_verified_at = NULL,
      error_message = 'HTTPS activation removed; operator review required'
  WHERE id = '<domain-row-id>'
    AND domain = '<customer-hostname>'
    AND verification_status = 'provisioning'
    AND activation_listener_rule_arn = '<recorded-listener-rule-arn>';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN
    RAISE EXCEPTION 'Expected one deactivated domain row, updated %', affected;
  END IF;
END $$;
COMMIT;
```

ACM certificate deletion is a separate decision: retain it if another binding uses it; otherwise delete it only after confirming it is unused. The customer's DNS records are customer-owned; ask them to remove the traffic CNAME when disconnecting. Remove the ACM validation CNAME only if the certificate will no longer need renewal. For a user-requested domain deletion, deactivate and remove the stack before deleting the app row, because the app's delete action does not remove ALB resources. Project deletion is also blocked while a domain is provisioning, verified, or carries activation evidence.

After **every Copilot frontend or environment update**, compare the current ALB, HTTPS listener, frontend target group, certificate list, and host rule with each active row and stack output. Copilot may replace its managed infrastructure; an external stack can then refer to stale ARNs or block a replacement. If any binding changed, stop new activations, deactivate affected rows, update/recreate each stack against the new resources, rerun the public HTTPS probe, and reactivate with the new evidence. Do not simply set the DB status back to `verified` using old ARNs. Periodically reconcile active rows, stacks, ACM certificates, listener rules, and customer DNS to catch orphaned resources.

## Capacity and source references

The default ALB quotas are **25 additional certificates** (excluding the default) and **100 non-default rules** per ALB. Both are adjustable, but check the account's current quotas and listener inventory before onboarding more domains. ACM issuance, DNS record behavior, stack limits, and any WAF or ALB rule conditions can add constraints. An exact-host rule consumes one priority and one rule per hostname. Do not promise unlimited custom domains on one Copilot ALB.

- [ACM DNS validation and renewal CNAMEs](https://docs.aws.amazon.com/acm/latest/userguide/dns-validation.html)
- [ALB HTTPS certificates and SNI selection](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/https-listener-certificates.html)
- [CloudFormation listener certificate resource](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-elasticloadbalancingv2-listenercertificate.html)
- [CloudFormation listener rule resource, priorities, and ARN output](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-elasticloadbalancingv2-listenerrule.html)
- [ALB quotas](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-limits.html)
