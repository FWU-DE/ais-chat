# Git Workflow

Branch names, commit messages and pull request conventions are defined in [AGENTS.md](../../AGENTS.md#git-conventions).

## Pull Requests and Code Reviews

All changes are merged into the protected `main` branch via pull requests. A pull request can only be merged if:

- the code review was approved, and
- all CI checks passed.

The reviewer ensures that the code follows the [conventions](../../AGENTS.md#code-conventions), contains no major bugs or performance problems, and is covered by tests where appropriate.

## CI Pipeline

| Workflow                                         | Trigger                      | Checks                                                                                                                             |
| ------------------------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [checks.yml](../../.github/workflows/checks.yml) | Pull request, push to `main` | Formatting (Prettier), type check, linting (ESLint), database schema check, unit tests with coverage                               |
| [e2e.yml](../../.github/workflows/e2e.yml)       | Pull request, push to `main` | E2E tests: `@smoke` tests on pull requests, full regression suite on `main` (see [testing.md](testing.md))                         |
| [docker.yml](../../.github/workflows/docker.yml) | Successful checks on `main`  | Builds the container images and publishes them to the GitHub Container Registry (see [docker-publishing.md](docker-publishing.md)) |
