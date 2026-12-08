# studio-v7 codemod reference

## Collecting pull requests

List the pull requests in the range. Most are squash-merged, with `(#123)` at the end of the subject; some arrive through merge commits, `Merge pull request #123 from …`. Collect both:

```sh
git -C "$SANITY_REPO" log --format='%s' origin/main..origin/next-major \
  | grep -oE '\(#[0-9]+\)$|^Merge pull request #[0-9]+' | grep -oE '[0-9]+' | sort -un
gh pr view <number> --repo sanity-io/sanity --json number,title,body
```

`gh pr list --repo sanity-io/sanity --base next-major --state merged --limit 1000 --json number,title,body` fetches most of them in one call; fetch the rest one by one.

Take the `### Notes for release` section of the body, up to the next heading of the same or a higher level. Also read `BREAKING CHANGE:` footers in the commit body (`git log --format='%B' -1 <sha>`). Hash the notes to detect edits:

```sh
printf '%s' "$NOTES" | shasum -a 256 | cut -d' ' -f1
```

A pull request with `!` in its title but no notes still needs a look: read its description and diff summary, and classify it.

## migration-steps.json

```jsonc
{
  "range": "origin/main..origin/next-major",
  "pullRequests": {
    "17102": {
      "title": "fix(core): ignore leftover scheduledPublishing and unstable_tasks options",
      "notesHash": "<sha256 of the notes>",
      "classification": "automatable",
      "summary": "Studio v7 ignores `scheduledPublishing` and `unstable_tasks`.",
      "migrations": ["scheduled-publishing", "unstable-tasks"],
      "decision": "approved", // set by a reviewer, never by you
    },
  },
  "exports": {
    "sanity:useSource": {
      "note": "Use `useWorkspace()` from `sanity`: the workspace has every property the source had.",
      "pr": 17028,
      "replacement": {"from": "sanity", "kind": "runtime", "name": "useWorkspace"},
      "approved": true, // set by a reviewer, never by you
    },
  },
}
```

`exports` keys are `<v6 import path>:<name>`, exactly as in the manifest. `generate.ts` rejects keys that aren't removals.

## Classifying steps

| Classification        | When                                                                                                                    | What you do                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `covered-by-manifest` | The step is "import X from Y instead" or "X is removed", and the manifest says the same                                 | Nothing more                                                                                                       |
| `replacement`         | A removed export has a successor with the same call signature, props or type shape                                      | Add an `exports` entry with `replacement`, without `approved`                                                      |
| `automatable`         | The notes give an exact before and after for a config key, a CLI config key or a dependency version, with no conditions | Write a config migration, list its id under `migrations`                                                           |
| `manual`              | Anything conditional, anything that needs judgement, anything about runtime behaviour                                   | Write a config migration that reports a `manual` finding when it can detect the case. Otherwise only the `summary` |
| `no-user-impact`      | Internal refactors, tests, docs, CI                                                                                     | Nothing more                                                                                                       |

Be conservative. A wrong automated change is worse than a manual step: the user trusts the codemod and stops reading.

Examples from sanity#17028 (workspace sources removed):

- `useSource()` → `useWorkspace()`: `replacement`, same return shape.
- `SourceProvider`: `manual`, no replacement ("read the workspace with `useWorkspace()`").
- `unstable_sources` with one source equal to the workspace: `automatable` (flatten it). With several sources, or a different project or dataset: `manual` (report it).
- `graphql[].source` in `sanity.cli.ts`: `automatable` only for `source` equal to the workspace's name; otherwise `manual`.

## Explaining removals

For each removal the generator counts as unexplained:

1. Find the pull request that removed it: search the collected notes for the name, then `git -C "$SANITY_REPO" log -S'<name>' --format='%s' origin/main..origin/next-major -- '<declaredIn from the manifest>'`.
2. Write one or two sentences for this export: what to use instead, or "No replacement: remove the usage." Rewrite the pull request's notes for this one name; don't paste them.
3. If nothing explains it, say so in the PR description rather than guessing.

## Writing a config migration

One file per migration in `codemods/studioV7/configMigrations/`, added to the list in `configMigrations/index.ts`. Copy `unstableTasks.ts`:

```ts
import {lineOf, optionAt} from '../config'
import {type MigrationFinding, renameKey} from './helpers'
import {type ConfigMigration} from './types'

/** Studio v7 reads `tasks` instead of the deprecated `unstable_tasks` alias (sanity#16302). */
export const unstableTasks: ConfigMigration = {
  appliesTo: 'studioConfig', // 'cliConfig' for sanity.cli.*, 'anyFile' for plugin options
  id: 'unstable-tasks',
  migrate: ({j, root, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      // Finds the option where it's written: the workspace, a `const` it names, or a spread
      const property = optionAt(j, root, workspace, ['unstable_tasks'])?.property
      if (!property) return []
      const line = lineOf(property)
      if (optionAt(j, root, workspace, ['tasks'])) {
        return [{action: 'manual', line, message: 'Keep one of `unstable_tasks` and `tasks`.'}]
      }
      // Renames the key where it's written, so comments and position stay
      renameKey(j, root, workspace, ['unstable_tasks'], 'tasks')
      return [{action: 'applied', line, message: 'Renamed `unstable_tasks` to `tasks`.'}]
    }),
  // For a loaded workspace the codemod couldn't find in the config (`paths` lists the options it sets)
  outside: ({paths}) =>
    paths.includes('unstable_tasks') ? 'Rename `unstable_tasks` to `tasks`.' : undefined,
  pr: 16_302,
}
```

- Read and edit options through `optionAt`, `optionObject`, `configObject`, `renameKey` and `removeNested`, not `findProperty` on the workspace: they follow a `const` the file only uses to build config, and spreads of one, and leave anything other code reads alone.
- Return `applied` findings for changes you made and `manual` findings for cases you detect but can't change safely. The report lists the manual ones with the pull request link.
- Leave values you can't read statically (variables, spreads, function calls) alone and report them as `manual`.
- Be idempotent: running the codemod twice changes nothing the second time.
- `workspaces` includes the objects a local factory or a `.map` callback returns. One such object can stand for several workspaces (`isTemplate` from `../config`), so a change that differs per workspace needs every workspace it stands for to agree, as `scheduledPublishing.ts` does with `studioWorkspaces`.
- Give a workspace migration an `outside` hook. The codemod loads the config to see every workspace, including ones built in another module or by code it can't follow, and reports what each hook returns for those. Without a hook, such a workspace gets no finding at all.
- A migration that takes the last use of a removed export, as `createAuthStore.ts` does, needs nothing more: the codemod then drops the import and reports it as unused.
- A migration that moves an option out of an object (`beta.reactActivityMode` to `reactActivityMode`) must move it for every workspace that reads that object: `sharingHolders` finds where each one writes it, and `removeShared` removes it and the object once it's empty. Removing alone is safe with `removeNested`.
- Set `plugins: true` when `definePlugin` can set the option too (check `PluginOptions` on `main`; v6 applies a plugin's value when the workspace doesn't set it). `migrate` then also gets each `definePlugin` object in any file, with `target: 'plugin'`, and `outside` gets the options the loaded config shows a plugin setting, with `{plugin}`. Word both for a plugin: it may come from a package. Return `undefined` from `outside` for a plugin's option that changes nothing for editors.
- A migration that only edits plugin calls (`pluginCalls` in `helpers.ts`) uses `appliesTo: 'anyFile'`, since plugins are often configured in a module the config imports.
- Test it in `src/actions/codemods/__tests__/studioV7.config.test.ts` with inline snapshots. Use the pull request's own before and after as the first test, then the edge cases: missing key, a variable value, several workspaces, already migrated.

Package requirements need no migration: the generator pins every package released with `sanity` to the new major, and the peer dependencies of `sanity` (React, styled-components) to the ranges it declares on the branch. Classify such a step `covered-by-manifest`. The codemod upgrades a pinned package only when the project declares it and its range doesn't already meet the pin.

## Scrubbing

The codemod's notes, report and PR ship to the public. Pull request text sometimes names customers. Remove customer and organization names, project ids, dataset names, domains, people's names and customer-specific schema or field names. Describe the problem generically. A ticket id or "came up in Slack" is fine.

## The pull request

- Draft, with the repo's PR template. Title: `feat(codemod): <what users get>`, or `fix(codemod): <what was wrong>` when only data is corrected.
- "Notes for release": one sentence on what the codemod now migrates.
- Description, for reviewers:
  - the range and manifest commit (`source` in the data),
  - new and changed automatable steps, each with its migration id,
  - proposed replacements awaiting `approved`,
  - steps you classified `manual`, so a reviewer can challenge them,
  - removals you couldn't explain,
  - the output of the target check and the dry run's report.
