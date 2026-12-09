# ADR-003: Managed Database

- **Date:** 2025-07-14
- **Status:** Accepted

## Context

The system uses two PostgreSQL databases (chatbot and API). The amount of data in the chatbot database will be large, so a scalable, performant and highly available database is required. Two options were considered:

| Option                       | Advantages                                                                                                     | Disadvantages                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Managed database by provider | Simple setup of a multi-node cluster, maintenance by the provider, high availability, easy scaling and backups | Higher costs, limited configuration and extensions, vendor lock-in, additional network hop       |
| Self-hosted in the cluster   | Full control over configuration and extensions, lower costs, data sovereignty, low latency                     | High effort for maintenance, failover, backup and scaling; risk of data loss on misconfiguration |

## Decision

A managed database is used. The database is a critical part of the system, and setting up and maintaining a highly available cluster with failover is not trivial.

## Consequences

- The managed database must support the pgvector extension.
- The application must not rely on database features that require superuser access.
