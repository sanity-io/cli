import {type ProjectTemplate} from '../types.js'

/**
 * Media Library config app: field (aspect) definitions for an organization's
 * Media Library, bundled into a federated remote with island-rendered custom
 * inputs. Unlisted — reachable only as `sanity init` with the template flag
 * set to `media-library-config`, not offered in the template prompt.
 *
 * Brings its own dependency set (neither the SDK-app nor the studio base
 * applies): field modules import `sanity` and `@sanity/ui` directly, and the
 * build bundles the island runtime from `sanity/media-library-island-runtime`
 * (in `sanity` since 6.20.0).
 *
 * The ranges below move as a set with the `sanity` major, so they're explicit
 * rather than resolved from `latest`: a new `sanity` major can change the
 * `@sanity/ui` major it depends on.
 */
const mediaLibraryConfigTemplate: ProjectTemplate = {
  dependencies: {
    // The @sanity/ui range `sanity` itself depends on, so one copy serves both
    // the field modules and the studio dependency tree.
    '@sanity/ui': '^4.4.16',
    // The react floor sanity 7 peer-requires.
    react: '^19.3.1',
    'react-dom': '^19.3.1',
    sanity: '^7.0.0',
    // Peer of both `sanity` and `@sanity/ui`, imported by @sanity/ui at
    // runtime and bundled into the island build — declared explicitly because
    // installs without auto-installed peers would fail at runtime. (Sanity's
    // own monorepos swap it for the `@sanity/css-in-js` fork via a pnpm
    // override; a scaffolded project has no override, so it needs the real
    // package.) The floor is the one sanity 7 peer-requires.
    'styled-components': '^6.7.0',
  },
  devDependencies: {
    '@sanity/eslint-config-studio': '^7',
    '@types/react': '^19',
    '@types/react-dom': '^19',
    eslint: '^10',
    // typescript-eslint (via eslint-config-studio) only supports TypeScript up to 6.0.x
    typescript: '~6.0',
    // The scaffolded eslint.config.mjs imports it directly (plugin declaration
    // for the restricted-imports override). Same range eslint-config-studio
    // uses, so npm dedupes to one instance — a second copy would make the
    // plugin redefinition conflict.
    'typescript-eslint': '^8',
  },
  scripts: {
    build: 'sanity build',
    deploy: 'sanity deploy',
    dev: 'sanity dev',
  },
  type: 'module',
  typescriptOnly: true,
}

export default mediaLibraryConfigTemplate
