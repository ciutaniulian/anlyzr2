# Board queue and recovery

The database is the durable source of work. Keep `anlyzr.board.worker.enabled=true` whenever SQS is enabled. The worker's scheduled sweep claims queued tasks, recovers expired 10-minute leases, and resumes dependencies even if the process stops after an SQS message was acknowledged. SQS is a run-scoped wakeup that accelerates this sweep; the message body is `{"runId":"..."}`.

`infra/board-queue.yml` provisions a standard queue, a 14-day dead-letter queue, managed encryption, mandatory TLS, and access for the existing application role. It requires `NamePrefix` and `WorkerRoleName`. Queue visibility is 600 seconds and redrive occurs after five deliveries. A long sweep can outlive visibility; atomic claims, run locking, attempt fences, and atomic result/accounting commits make repeated delivery safe. Do not disable the database poller when enabling SQS.

After deploying the template in staging, set `anlyzr.board.sqs.enabled=true`, `anlyzr.board.sqs.queue-url` from `QueueUrl`, and `anlyzr.board.sqs.region` from `Region`. These Spring properties can be supplied as `ANLYZR_BOARD_SQS_ENABLED`, `ANLYZR_BOARD_SQS_QUEUEURL`, and `ANLYZR_BOARD_SQS_REGION`. Use the application task role's default AWS credentials chain; do not save access keys in application data.

A message is acknowledged only when its run's available work has a durable outcome, including a persisted provider failure, or no queued work remains for that run. A second worker may already hold a lease. Database polling finishes its result or later recovers expiry. Database/SQS exceptions leave the message unacknowledged. Malformed messages stay for DLQ redrive; their bodies are not logged. A canceled run cannot accept late completion, and explicit retry requeues only unfinished tasks while preserving completed artifacts and accounting.

Required staging probes after AWS access is supplied:

1. Publish a real run, then publish its wakeup twice; verify one artifact and one ledger entry per completed task.
2. Stop a worker after claim, restart it, and verify recovery after lease expiry. Stop it after completion but before message deletion, then confirm repeat delivery adds no ledger entry.
3. Run two application instances against one database and queue; verify dependency order and no duplicate completion.
4. Send malformed JSON, verify no task execution, and confirm automatic movement to the DLQ after five deliveries. Correct the source before redriving it.
5. Watch queue age, visible messages, and DLQ depth in CloudWatch. Alert on nonzero DLQ depth and age exceeding the expected board duration. Operator access for inspecting/redriving the DLQ is separate from the application's least-privilege role.

Local SDK/HTTP contract and database race tests do not prove AWS IAM, networking, redrive, or instance lifecycle behavior. No AWS deployment is performed by these instructions.
