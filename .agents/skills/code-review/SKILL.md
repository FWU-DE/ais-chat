---
name: code-review
description: Guidelines for reviewing code in this repository. Apply when performing or assisting with code reviews.
---

# Code Review Guidelines

## Next.js RSC → Client Component Serialization

**Do NOT flag `Date` objects passed as props from Server Components to Client Components as a serialization bug.**

React's RSC wire format (used by Next.js App Router) natively supports `Date` objects and reconstructs them as proper `Date` instances on the client.

A real serialization concern only applies when data crosses a plain JSON boundary (e.g., a REST API response parsed with `JSON.parse`, `localStorage`, or `URLSearchParams`).

## Hydration Safety in Client Components

Flag code in client components that reads browser-only values during render or in `useState` initializers: `sessionStorage`, `localStorage`, `window`, `navigator`, `document`, `crypto.randomUUID()`, `Math.random()`, `Date.now()` or `new Date()`. The server renders these components too, so such values make the first browser render differ from the server HTML.

Expected alternatives: `useSessionStorageState` for `sessionStorage`, `useSyncExternalStore` with a server snapshot for other browser values, and creating ids or timestamps in event handlers or effects. Reading these values inside event handlers or effects is fine. See "Avoiding Hydration Errors" in the root `AGENTS.md`.

## E2E Test Tags

All newly added e2e tests must include `{ tag: '@smoke' }` so they run in the PR e2e pipeline. Flag any new e2e test missing this tag in review.
