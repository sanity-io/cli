/**
 * Composition of the pure aspect-sync contract (`./contract.ts`) with the
 * CLI's Media Library API services, for `sanity deploy` of a media-library
 * config app.
 *
 * Split into a read-only **plan** and a mutating **apply** so the deploy flow
 * can report the plan — including the deletion list — in both dry-run and
 * real mode before anything is written:
 *
 * - {@link planAspectSync}: evaluate + serialize + validate every config
 *   field module, resolve the target media library, and diff against the
 *   stored aspect ids. No mutations.
 * - {@link applyAspectSync}: apply the plan's upserts and deletes as one
 *   mutation transaction.
 */

import path from 'node:path'

import {exitCodes, importModule} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'
import {validateMediaLibraryAssetAspect} from '@sanity/schema/_internal'

import {getStoredAspectValidation, mutateAspects} from '../../../services/mediaLibraries.js'
import {resolveMediaLibrary} from '../resolveMediaLibraryId.js'
import {
  type AspectDocument,
  buildSyncMutations,
  computeMirrorDiff,
  type FieldEntry,
  serializeField,
} from './contract.js'
import {extractValidationManifest, storedValidationRulePaths} from './validationManifest.js'

/** The read-only sync plan `sanity deploy` reports before mutating. */
export interface AspectSyncPlan {
  /** The documents the sync upserts, one per config field. */
  documents: AspectDocument[]
  mediaLibraryId: string
  /**
   * Per-field dot-paths with validation stored as markers only (custom
   * callbacks, callbacks taking `context`): enforced where the config app
   * runs, not by stored readers.
   */
  notEvaluatedRulesByField: Record<string, string[]>
  /** Per-field dot-paths with stored validation rules that the sync replaces with none. */
  removedRulesByField: Record<string, string[]>
  /** Stored aspect ids with no matching config field — deleted by the sync. */
  staleIds: string[]
  /** Per-field dot-paths stripped during serialization, for fields that had any. */
  strippedByField: Record<string, string[]>
  /** Fields whose validation could not be extracted, synced without `validationManifest`. */
  validationErrorsByField: Record<string, string>
}

interface AspectSyncFailure {
  message: string

  /** Exit code a real deploy uses for this failure; defaults to 1. */
  exitCode?: number
  solution?: string
}

export type AspectSyncPlanResult = {failure: AspectSyncFailure} | {plan: AspectSyncPlan}

/**
 * Build the sync plan: evaluate, serialize, and schema-validate every field
 * module before touching the network, then resolve the target library and
 * diff against its stored aspect ids. Read-only.
 */
export async function planAspectSync(options: {
  fields: readonly FieldEntry[]
  mediaLibraryId?: string
  organizationId: string
  workDir: string
}): Promise<AspectSyncPlanResult> {
  const {fields, mediaLibraryId: explicitMediaLibraryId, organizationId, workDir} = options

  // Evaluate + serialize + validate every field module before touching the
  // network, collecting all failures so one broken module doesn't hide the next.
  const documents: AspectDocument[] = []
  const strippedByField: Record<string, string[]> = {}
  const notEvaluatedRulesByField: Record<string, string[]> = {}
  const validationErrorsByField: Record<string, string> = {}
  const failures: string[] = []

  for (const entry of fields) {
    try {
      // jsx: fields may be .tsx modules (custom input components) — the
      // template ships one — and jiti does not parse JSX by default.
      const definition = await importModule(path.resolve(workDir, entry.src), {jsx: true})
      const {document, stripped} = serializeField(entry, definition)

      const [valid, validationErrors] = validateMediaLibraryAssetAspect(document.definition)
      if (!valid) {
        const messages = validationErrors.flat().map((problem) => problem.message)
        failures.push(`${entry.name}: schema validation failed: ${messages.join('; ')}`)
        continue
      }

      // Best effort: a field that cannot be compiled for extraction still
      // syncs its definition, as it did before validation was stored.
      try {
        const {manifest, notEvaluatedRulePaths} = extractValidationManifest(definition)
        document.validationManifest = manifest
        if (notEvaluatedRulePaths.length > 0) {
          notEvaluatedRulesByField[entry.name] = notEvaluatedRulePaths
        }
      } catch (error) {
        validationErrorsByField[entry.name] = getErrorMessage(error)
      }

      documents.push(document)
      if (stripped.length > 0) strippedByField[entry.name] = stripped
    } catch (error) {
      failures.push(`${entry.name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  if (failures.length > 0) {
    return {
      failure: {
        exitCode: exitCodes.USAGE_ERROR,
        message: `${failures.length === 1 ? 'A config field' : `${failures.length} config fields`} cannot sync to stored aspect documents:\n${failures.map((failure) => `  - ${failure}`).join('\n')}`,
        solution: 'Fix the field modules listed above, then deploy again',
      },
    }
  }

  const library = await resolveTargetMediaLibrary(organizationId, explicitMediaLibraryId)
  if ('failure' in library) return library

  const stored = await getStoredAspectValidation(library.mediaLibraryId)
  const {staleIds} = computeMirrorDiff(
    documents,
    stored.map((doc) => doc._id),
  )

  return {
    plan: {
      documents,
      mediaLibraryId: library.mediaLibraryId,
      notEvaluatedRulesByField,
      removedRulesByField: findRemovedRules(documents, stored),
      staleIds,
      strippedByField,
      validationErrorsByField,
    },
  }
}

/**
 * Apply the plan as one mutation transaction: upsert every config document,
 * delete every stale stored document. Definitions only — asset data under
 * `aspects.<name>` is never touched.
 */
export async function applyAspectSync(plan: AspectSyncPlan): Promise<void> {
  await mutateAspects({
    mediaLibraryId: plan.mediaLibraryId,
    mutations: buildSyncMutations(plan.documents, plan.staleIds),
  })
}

/**
 * Stored rules a redeploy would drop, e.g. after `sanity media pull-aspects`
 * generated a module without them. Paths whose rules the config still
 * declares, even as "not evaluated" markers, are not reported, nor are fields
 * whose extraction failed: their rules are still in the config, and
 * `validationErrorsByField` reports them.
 */
function findRemovedRules(
  documents: AspectDocument[],
  stored: Array<{_id: string; validationManifest?: unknown}>,
): Record<string, string[]> {
  const storedById = new Map(stored.map((doc) => [doc._id, doc.validationManifest]))
  const removed: Record<string, string[]> = {}
  for (const document of documents) {
    if (!document.validationManifest) continue
    const kept = new Set(storedValidationRulePaths(document.validationManifest))
    const paths = storedValidationRulePaths(storedById.get(document._id)).filter(
      (rulePath) => !kept.has(rulePath),
    )
    if (paths.length > 0) removed[document._id] = paths
  }
  return removed
}

/**
 * Shares the one resolution rule (`resolveMediaLibrary`) with the media
 * commands, mapped to deploy-check failures. Ambiguity always fails here —
 * deploy can run unattended (CI), so it never prompts, and a sync that
 * guesses the target would mirror the config into the wrong library. Misuse
 * (a bad flag value, a missing required flag) carries the usage exit code;
 * a missing library is an environment problem and keeps the default.
 */
async function resolveTargetMediaLibrary(
  organizationId: string,
  explicitMediaLibraryId: string | undefined,
): Promise<{failure: AspectSyncFailure} | {mediaLibraryId: string}> {
  const resolution = await resolveMediaLibrary({
    mediaLibraryIdFlag: explicitMediaLibraryId,
    organizationId,
  })
  if (resolution.type === 'resolved') {
    return {mediaLibraryId: resolution.mediaLibraryId}
  }
  // Deploy-specific wording over the shared resolution's generic remedies:
  // the install matters *before deploying the config*, and deploy never
  // prompts, so the ambiguity message says the sync needs an explicit target.
  return {
    failure: {
      ...(resolution.type === 'none-active' ? {} : {exitCode: exitCodes.USAGE_ERROR}),
      message:
        resolution.type === 'ambiguous'
          ? `${resolution.message} — the sync needs an explicit target`
          : resolution.message,
      solution:
        resolution.type === 'none-active'
          ? 'Install the Media Library for the organization before deploying its config'
          : resolution.solution,
    },
  }
}
