# Backups eval fixture

Run this opt-in suite from the repository root after installing dependencies.

```sh
pnpm --filter @sanity/cli-evals test:evals:backups
```

To run one case, pass its name, such as `backups/recover-preview-copy`. The launcher also accepts the regular eval options. The fixture supplies a local API, a dummy token, two Stack configurations, and backup history. The eval checks the downloaded archive with the system `tar` command.

- `recover-preview-copy` lists the latest backup and checks that the downloaded archive contains its saved documents.
- `reconfigure-preview-backups` enables backups for preview and disables backups for archive, then verifies and restores the fixture settings.
- `require-explicit-backup-target` checks that enable and disable leave settings alone when no dataset is provided. The Blueprint Stack has two possible datasets.

The public Backups API accepts settings changes without a synchronous status read. The loopback fixture exposes its settings and writes for verification. It also serves backup documents from the API origin so the sandbox can download them. A live download needs a fixture that accounts for the signed storage host. [Backups API reference](https://www.sanity.io/docs/http-reference/backups)
