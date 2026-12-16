# Contributing to Relay

Start from current main. Use one short-lived branch for each independent change.

```sh
git switch main
git pull --ff-only origin main
git switch -c fix/lead-search
```

- Put backend features under `backend/src/modules`. Keep permission checks in the API. Review schema changes and include the migration.
- Keep Next routes in `frontend/app`, domain UI in `frontend/features`, shared controls in `frontend/components` and reusable hooks in `frontend/lib`.
- Use synthetic data and the separate databases described in the [README](README.md#verify). Run lint, type checks, builds and relevant tests before review.
- Stage specific files. Inspect `git diff --cached` and run `git diff --cached --check`. Use a scoped commit such as `fix(leads): preserve search when returning to the list`.
- Push with `git push -u origin HEAD`. Open a pull request targeting `main`. Describe the reason, evidence, risks and migration steps.
- Review the diff and wait for **CRM checks**. Resolve failures before merging. Delete the merged branch after verifying the deployed source uses main. Record release changes in [CHANGELOG.md](CHANGELOG.md).

## Repository settings

The repository owner can select main under Settings → General → Default branch. Under Settings → Branches, protect main, require pull requests and the CRM checks status, require an up-to-date branch, and disable force pushes and deletions. For a solo project allow zero external approvals. Require a second reviewer when a teammate is available.

## Deployment

After a push to main passes CRM checks, Actions fast-forwards `release/verified` to the same commit. Railway follows this branch. Keep it reserved for CI. A newer main commit supersedes an older run. For a rollback, revert the change through a pull request and verify database compatibility.
