# ADR-008: AI Provider Gateway

- **Date:** 2026-07-06
- **Status:** Accepted

## Context

The application used individual provider adapters for Azure OpenAI, OpenAI, IONOS, Google Vertex AI and Anthropic. An AI gateway should take over these tasks:

- a uniform interface for all providers,
- load balancing and failover between regions and providers,
- central configuration of provider credentials,
- future governance features such as guardrails.

IONOS offers an OpenAI-compatible API that is not fully compatible, so the gateway must support custom providers. This left LiteLLM and Bifrost.

Both meet the basic requirements. LiteLLM has broader provider coverage and more features for guardrails and billing. Bifrost fits the target architecture better: the application can use its own Bifrost provider, IONOS can be encapsulated as a custom provider, Google authentication via service account remains possible, and the gateway configuration stays lean.

## Decision

Bifrost is used as AI gateway. The application uses a Bifrost provider; all LLM providers, including IONOS, are configured as upstreams in Bifrost.

## Consequences

- Provider credentials are managed in the admin app and synchronized to Bifrost.
- Bifrost must be operated together with the application.
