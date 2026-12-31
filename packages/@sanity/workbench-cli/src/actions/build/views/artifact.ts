import {VIEW_CONTRACT_VERSION, type ViewSurface} from '../../../contract.js'
import {type GeneratedArtifact} from '../artifact.js'
import {renderRemote} from '../render-remote.js'

/** Subdirectory under the federation runtime dir where view artifacts are written. */
const VIEWS_DIR_NAME = 'views'

/**
 * An interface to generate render artifacts for. The `src` file default-exports
 * a view component.
 * @internal
 */
export interface InterfaceArtifact {
  /** Interface name, unique within the app. */
  name: string
  /** Path to the interface `src` file, relative to the app root (or absolute). */
  src: string
  /** The view surface, which names the artifact's module-federation expose. */
  surface: ViewSurface
}

/**
 * Expand each view into one render-contract artifact, bound as the `App` the
 * render contract renders behind an HMR boundary, so view edits re-render through
 * the new module. Windows load outside this path, so they produce no artifact.
 */
export function viewArtifacts(views: readonly InterfaceArtifact[]): GeneratedArtifact[] {
  return views
    .filter((view) => view.surface !== 'window')
    .map((view) => ({
      expose: `./${VIEWS_DIR_NAME}/${view.name}/${view.surface}`,
      path: `${VIEWS_DIR_NAME}/${view.name}/${view.surface}.js`,
      source: ({isolateStyles, resolveImport}) =>
        renderRemote({
          app: '() => React.createElement(view)',
          hmr: true,
          isolateStyles,
          preamble: `import view from ${JSON.stringify(resolveImport(view.src))}`,
          version: String(VIEW_CONTRACT_VERSION),
          viewType: view.surface,
        }),
    }))
}
