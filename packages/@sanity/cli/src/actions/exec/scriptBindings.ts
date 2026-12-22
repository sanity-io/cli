import {type ResourceBinding} from '@sanity/cli-core/tasks'

export const SCRIPT_BINDINGS_REQUEST = 'sanity:exec:resource-bindings'

export type ScriptBindingsResponse = {bindings: ResourceBinding[]} | {error: string}
