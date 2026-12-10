# ADR-010: Scheduled Tasks

- **Date:** 2026-11-06
- **Status:** Accepted

## Context

The application has recurring maintenance tasks: deleting expired conversations, cleaning up empty entities, web chunks and unused files, and recalculating the popularity of shared content. Each task is an admin route protected by an API key and can take several minutes:

- `DELETE /api/v1/admin/delete-conversation`
- `DELETE /api/v1/admin/cleanup`
- `POST /api/v1/admin/refresh-popularity`

A scheduler inside the application (timer or cron library) was rejected:

- With multiple replicas, every instance would run the task, requiring leader election or a distributed lock.
- Restarts and rolling updates reset or duplicate timers.
- Long-running tasks would compete with request handling for resources.
- Schedules could only be changed with a new deployment.

## Decision

A separate container calls the admin routes on a schedule. The application does not schedule anything itself. The same routes are used for manual triggers in the admin app.

For self-hosted and local setups, the Compose service `scheduled-tasks` runs [devops/docker/scheduled-tasks.sh](../../devops/docker/scheduled-tasks.sh): popularity is refreshed hourly, the cleanup runs daily, and failed calls are retried after 60 seconds. Unused S3 files are not deleted there (`deleteUnusedS3Files` is omitted), as several deployments may share one S3 storage.

## Consequences

- Every deployment must call the routes itself, otherwise cleanup and popularity are never updated.
- The tasks must be idempotent, as a manual run can overlap with a scheduled run.
