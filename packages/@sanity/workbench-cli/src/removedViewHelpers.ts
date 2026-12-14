import {type WebWorkerProps} from '@sanity/sdk/dashboard'

// Published `sanity/dashboard` re-exports these from `@sanity/cli/runtime`, so they must exist for it to load.

/**
 * @deprecated Removed. Default-export a plain React component from the view's `src` file instead.
 * @public
 */
export function unstable_defineView(..._args: unknown[]): never {
  throw new Error(
    '`unstable_defineView` was removed. Default-export a plain React component from the view `src` file. Run `sanity codemod dashboard-views-v1` to migrate tile and asset source views.',
  )
}

/**
 * @deprecated Removed. Default-export a plain function that receives `WebWorkerProps` from the web worker's `src` file instead.
 * @public
 */
export function unstable_defineService(..._args: unknown[]): never {
  throw new Error(
    '`unstable_defineService` was removed. Default-export a plain function that receives `{bus, worker}` from the web worker `src` file. Run `sanity codemod dashboard-views-v1` to migrate it.',
  )
}

/**
 * @deprecated Use `WebWorkerProps['bus']`.
 * @public
 */
export type ServiceBus = WebWorkerProps['bus']
