---
name: studio-v7-codemod
description: Regenerates the `sanity codemod studio-v7` codemod from the sanity repo's v6 to v7 export changes manifest and the "Notes for release" of the pull requests in a commit range. Use when asked to regenerate, refresh or update the studio-v7 codemod, when the sanity v7 branch (next-major) gains breaking changes, or when a reviewer questions its migration steps.
---

# Regenerate the studio-v7 codemod

The codemod lives in `packages/@sanity/cli`:

| Part                    | Path                                             | Who changes it                                 |
| ----------------------- | ------------------------------------------------ | ---------------------------------------------- |
| Transform               | `codemods/studioV7.ts`, `codemods/studioV7/*.ts` | People, rarely                                 |
| Data                    | `codemods/studioV7/data.generated.json`          | `scripts/studio-v7/generate.ts`, never by hand |
| Decisions               | `scripts/studio-v7/migration-steps.json`         | You, reviewed in the PR                        |
| Config migrations       | `codemods/studioV7/configMigrations/*.ts`        | You, one per automatable PR step               |
| Prompt, upgrade, report | `src/actions/codemods/studioV7*`                 | People, rarely                                 |

Your job is the decisions and the config migrations. Everything else is deterministic: run it, don't rewrite it.

## Inputs

- A local `sanity` checkout: `SANITY_REPO`, default `../sanity` next to this repo.
- A branch (`next-major` means `origin/main..origin/next-major`) or a commit range.
- `gh` signed in, and `git`. Use only these: the people running this skill may not have other tools. (In a jj checkout, pass `--vcs jj` to the scripts, with refs like `next-major@origin`.)

## Workflow

Copy this checklist into your reply and tick it off:

- [ ] 1. Fetch: `git -C "$SANITY_REPO" fetch origin main next-major`
- [ ] 2. Generate: `pnpm --filter @sanity/cli exec tsx scripts/studio-v7/generate.ts --sanity-repo "$SANITY_REPO" --ref origin/next-major --base origin/main`. It prints how many removals still say only "Removed in v7." and the versions it pins: the packages released with `sanity` and its peer dependencies, read from the branch. If it reports problems, fix `migration-steps.json`; never edit the manifest or the data.
- [ ] 3. Collect pull requests in the range, and their notes (see [REFERENCE.md](REFERENCE.md#collecting-pull-requests)). Skip any whose `notesHash` in `migration-steps.json` is unchanged.
- [ ] 4. Classify each new or changed step (see [REFERENCE.md](REFERENCE.md#classifying-steps)) and record it under `pullRequests`.
- [ ] 5. Explain every removal that still says only "Removed in v7.": add an `exports` entry with the note and pull request (see [REFERENCE.md](REFERENCE.md#explaining-removals)).
- [ ] 6. Propose replacements for removed exports with an exact, same-shape successor. Leave `approved` unset: a reviewer sets it. Removals the manifest marks `reason: "renamed"` are replaced already, without an entry.
- [ ] 7. Write a config migration for each `automatable` step (see [REFERENCE.md](REFERENCE.md#writing-a-config-migration)).
- [ ] 8. Format what you wrote (`pnpm format packages/@sanity/cli/scripts/studio-v7 packages/@sanity/cli/codemods/studioV7`: `JSON.stringify` doesn't match `oxfmt`), regenerate (step 2), then validate (below).
- [ ] 9. Scrub customer details from everything you wrote (see [REFERENCE.md](REFERENCE.md#scrubbing)).
- [ ] 10. Open a draft PR (see [REFERENCE.md](REFERENCE.md#the-pull-request)).

## Validate

1. Unit tests: `pnpm test:unit studioV7`.
2. Data is fresh: rerun step 2 with `--check`.
3. Targets exist on v7. In a worktree of the v7 branch, install and build `sanity`, then:
   ```sh
   git -C "$SANITY_REPO" worktree add ../sanity-v7 origin/next-major
   (cd ../sanity-v7 && pnpm install && pnpm build)
   pnpm --filter @sanity/cli exec tsx scripts/studio-v7/checkTargets.ts --studio ../sanity-v7/dev/test-studio
   ```
   The check runs in a temporary directory and leaves the studio alone. A target package the studio doesn't have, such as a plugin that a removed export moved to, is installed there from npm for the check, so it needs network access.
   Every failure is a wrong move, rename or replacement. Fix it at its source.
4. Dry run on a v6 studio: build this repo (`pnpm build:cli`), copy `dev/test-studio` from a `main` checkout of `sanity`, and run `node <this repo>/packages/@sanity/cli/bin/run.js codemod studio-v7 --dry` in the copy. Read the report: every "Removed exports still in use" entry should say what to do.

5. Type-check the result against v7: run the transform on a copy of the v6 `dev/test-studio`, copy the migrated files over `../sanity-v7/dev/test-studio` (keep its `package.json` and `tsconfig.json`), and run `pnpm exec tsc --noEmit -p .` there. Only errors in the studio's own files count (the tsconfig also reaches into package sources). Every remaining error needs a config migration, a manual finding, or a line in the PR description saying why not.

## Rules

- Never edit `data.generated.json` or the `sanity` manifest. Wrong data means wrong steps, a wrong manifest (fix it in `sanity`), or a generator bug.
- Never set `approved: true` yourself. Never classify a step `automatable` when its notes make the change conditional ("if the source pointed at a different dataset…"): that's `manual`.
- Keep a reviewer's `decision` unless the pull request's notes changed.
