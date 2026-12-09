# Dependency Updates

Dependencies are kept up to date to close security vulnerabilities (CVEs) early and keep the code maintainable. Updates are proposed as pull requests and pass the regular CI checks before they are merged.

## Dependabot

GitHub Dependabot is configured in [.github/dependabot.yml](../../.github/dependabot.yml):

- **Ecosystems:** npm, Docker base images, Docker Compose and GitHub Actions.
- **Interval:** weekly, to limit the number of pull requests.
- **Grouping:** minor and patch updates are grouped to reduce the review effort.
- **Cooldown:** new npm versions are only proposed after 5 days, to avoid compromised or withdrawn releases.
- **Exceptions:** major updates of Node.js and `@types/node` are ignored, as the project stays on the Node.js LTS version. They are planned manually.
- **Security updates:** Dependabot security alerts create pull requests immediately, ignoring the cooldown.

## Manual Updates

If Dependabot cannot update a vulnerable transitive dependency, e.g. due to version conflicts, it is pinned under `overrides` in [pnpm-workspace.yaml](../../pnpm-workspace.yaml). The key is the affected version range, the value the minimum fixed version:

```yaml
overrides:
  minimatch@>=9.0.0 <9.0.7: 9.0.7
```

Direct dependencies are always pinned to exact versions (see [AGENTS.md](../../AGENTS.md#dependencies)).
