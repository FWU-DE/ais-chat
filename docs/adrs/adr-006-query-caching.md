# ADR-006: Database Query Caching

- **Date:** 2025-12-19
- **Status:** Accepted

## Context

Frequent SQL queries should be cached to reduce the database load. Two options were considered:

- **Shared cache (Redis/Valkey):** one cache for all containers and invalidation on changes is possible, but requires an additional dependency and a network request per query.
- **In-memory cache:** no additional dependency, but each container holds its own data and invalidation on changes is not easily possible.

## Decision

An in-memory cache is used, based on the caching functionality of Drizzle.

- Only rarely changed data where eventual consistency is acceptable is cached, e.g. federal states and LLM models.
- Queries opt in explicitly with `$withCache()`.
- Entries expire after a short time, configured with `DB_CACHE_TTL_SECONDS` (e.g. 300 seconds).
- The admin app does not use the cache, so admins always see the current data they edit.

## Consequences

Changes made in the admin app become visible in the chatbot after the cache TTL at the latest.
