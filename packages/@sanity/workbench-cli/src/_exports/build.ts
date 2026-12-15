// Node-only build entry: the module-federation Vite plugins that
// `@sanity/cli-build`'s `getViteConfig` swaps in for a workbench app, plus the
// resolver the build reads declared views/web workers from. The build needs no
// deploy-time guards, so it takes the bare `resolveWorkbenchApp` — the guarded
// view (`getWorkbench`) is the deploy entry's export.

export {startBuildSummary} from '../actions/build/buildSummary.js'
export {readBuiltManifest} from '../actions/build/readBuiltManifest.js'
export {
  RESOURCE_BINDINGS_CHUNK_NAME,
  RESOURCE_BINDINGS_ENTRY_IMPORT,
  RESOURCE_BINDINGS_FILENAME,
  RESOURCE_BINDINGS_MODULE_SOURCE,
  RESOURCE_BINDINGS_TOKEN,
  resourceBindingsChunkFileName,
  resourceBindingsCodeSplittingGroup,
} from '../actions/build/resource-bindings.js'
export {buildFederatedApp} from '../actions/build/vite/discover-shared-dependencies.js'
export {workbenchOptimizeDeps} from '../actions/build/vite/optimize-deps.js'
export {collectExports} from '../actions/build/vite/plugins/plugin-sanity-auto-updates.js'
export {workbenchVitePlugins} from '../actions/build/vite/workbench-vite-plugins.js'
export {buildAppId} from '../appId.js'
export {
  DASHBOARD_CONFIG_CONTRACT_VERSION,
  MEDIA_LIBRARY_CONFIG_CONTRACT_VERSION,
} from '../contract.js'
export {
  resolveAppEntry,
  resolveWorkbenchApp,
  type WorkbenchExposes,
} from '../resolveWorkbenchApp.js'
export {resolveWorkbenchConfig} from '../resolveWorkbenchConfig.js'
