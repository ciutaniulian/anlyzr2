# Release recovery before connecting services

This procedure is prepared locally. No AWS release, certificate change, ECS rollback or RDS recovery has been executed. The first deployed version establishes the baseline; a subsequent release needs its own compatibility rehearsal against that exact baseline.

## Record the baseline

Before each release, retain the reviewed source revision, frontend/backend image digests, complete ECS task-definition ARNs, Copilot manifests, environment/secret version identifiers, current Flyway versions and a fresh database backup. Keep credentials out of this record. Record custom-domain stack outputs and listener/certificate bindings as described in [CUSTOM_DOMAIN_ACTIVATION.md](CUSTOM_DOMAIN_ACTIVATION.md).

The RDS template in `copilot/environments/addons/postgres.yml` retains replacement/deletion snapshots and configures seven-day production backups. A declared backup policy is not evidence that an accessible recovery point exists. Check the actual backup and restore it to a new isolated database before relying on it.

## Rehearse locally

1. Use [DATABASE_RECOVERY.md](DATABASE_RECOVERY.md) to create an exclusive archive and restore it to a newly named PostgreSQL database. Never reuse the running application database. `scripts/test-database-recovery.py` exercises the real PostgreSQL archive tools and refusal paths without AWS credentials.
2. Run the candidate against the recovered copy and verify migration completion, login, project read/write, denied access, outreach retry/tracking, role restrictions and a completed board run. Retain the original archive unchanged.
3. Run the exact previous backend/frontend artifacts against another copy of the upgraded database. Verify the same journeys, including all new role restrictions. A successful process startup or additive SQL migration alone does not prove compatibility. Stop the old artifact before accepting new writes in that rehearsal.
4. Verify that a failed candidate can be replaced by the baseline artifact without duplicating provider calls or credit entries. Unknown email outcomes still require provider reconciliation; do not reset them to queued. External payments and deliveries remain external acceptance items.

V43–V46 add schema, but they also change behavior. A backend predating custom roles can grant excessive access to restricted team members. A backend predating tracking can break previously sent tracked links. Such a version is ineligible for an application-only rollback unless these paths remain safely served and explicitly verified. Prefer a forward correction while the current schema and authorization remain intact.

## Recover a deployed application

First stop new release attempts and select the recorded recovery point. An application-only rollback may proceed only after the compatibility rehearsal above passes and the recorded images still resolve to their original digests. Discover the actual ECS cluster/service names; do not infer them from examples. For the repository's rolling ECS deployment, the emergency operator command is:

```powershell
aws ecs update-service --region $Region --cluster $Cluster --service $Service --task-definition $RecordedTaskDefinitionArn
aws ecs wait services-stable --region $Region --cluster $Cluster --services $Service
```

Check each exit status. Repeat only for the frontend/backend pair that was tested together. Use the complete recorded task revision; an unversioned family selects the latest revision. Inspect task/image identity, health, public API routing, role denials and MCP reconnection. Reconcile this emergency service change with the reviewed Copilot source before the next deployment. Recheck every customer-domain binding after a frontend/environment change.

For an incompatible schema or authorization change, keep application writes and asynchronous consumers stopped while restoring the chosen pre-release backup to a new private database. Validate it with the baseline artifact before deliberately switching the database endpoint. Preserve the failed database for investigation. Restoring a backup omits later writes: identify and reconcile those records, provider receipts and payment events before reopening traffic. Never downgrade by deleting Flyway history or dropping new columns on the live database.

The ECS command semantics were checked against [AWS UpdateService](https://docs.aws.amazon.com/cli/latest/reference/ecs/update-service.html). [Copilot service deployment](https://aws.github.io/copilot-cli/docs/commands/svc-deploy/) governs the normal deployment path; a rebuilt image tag is not proof of an identical previous artifact.
