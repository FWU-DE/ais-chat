# ADR-002: Budgets and Cost Reporting

- **Date:** 2025-02-03
- **Status:** Accepted

## Context

LLM requests cause costs, which are paid per federal state. The budget of a federal state is shared between the chatbot and other applications that use the API. Users should also understand that LLM interactions consume resources.

## Decision

- **API keys** have a monthly limit. This divides the budget of a federal state between the chatbot and other applications.
- **User limits** in the chatbot are based on typical use cases and are configurable per federal state (separate limits for teachers and students).
- **Vouchers** allow increasing a user's budget.
- **Reporting:** the API provides a monthly cost report per project (`/v1/admin/report/:year`).

## Consequences

- Costs are tracked twice: per API key in the API database and per user in the chatbot database.
- The limits are configured in the admin app.
