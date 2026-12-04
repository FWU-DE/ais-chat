# ADR-005: Load Testing with k6

- **Date:** 2025-08-05
- **Status:** Accepted

## Context

Load tests should verify that the system can handle the expected number of parallel requests, find the point at which it fails, check whether it recovers, and identify bottlenecks. Local k6 tests were limited to fewer than 300 parallel users.

## Decision

Grafana Cloud k6 is used for load tests:

- Tests are written in JavaScript/TypeScript, the language already used in the project, and existing k6 scripts can be reused.
- Tests can run locally with few users and be scaled in the cloud.
- Pay-as-you-go pricing, as tests are not run continuously.
- Results can be analysed together with the metrics in Grafana and Prometheus.

A mock of the identity provider is used for the login of test users.

## Consequences

See [testing.md](../concepts/testing.md#load-tests) for the test types and scenarios.
