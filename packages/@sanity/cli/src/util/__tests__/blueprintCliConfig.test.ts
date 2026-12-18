import {type BlueprintStudioResource} from '@sanity/blueprints'
import {type CliConfig} from '@sanity/cli-core'
import {NotFoundError} from '@sanity/cli-core/errors'
import {describe, expect, test, vi} from 'vitest'

import {getBlueprintStudioCliConfig} from '../blueprintCliConfig.js'

const viteConfig = {resolve: {alias: {'@': './src'}}}

const missing = () =>
  Promise.reject(new NotFoundError('No CLI config found at /repo/studio/sanity.cli.(ts|js)'))

function studio(settings: Partial<BlueprintStudioResource> = {}): BlueprintStudioResource {
  return {
    autoUpdates: {enabled: true},
    name: 'studio',
    root: 'studio',
    slug: 'studio',
    title: 'Studio',
    type: 'sanity.studio',
    ...settings,
  }
}

function resolveWith(loadCliConfig: () => Promise<CliConfig>, declared: BlueprintStudioResource) {
  const warn = vi.fn()
  return {result: getBlueprintStudioCliConfig({loadCliConfig, studio: declared, warn}), warn}
}

describe('getBlueprintStudioCliConfig', () => {
  test('uses the defineStudio settings when sanity.cli is missing', async () => {
    const {result, warn} = resolveWith(
      missing,
      studio({minify: false, reactCompiler: true, sourceMap: true, vite: viteConfig}),
    )

    await expect(result).resolves.toStrictEqual({
      deployment: {autoUpdates: true},
      reactCompiler: true,
      vite: viteConfig,
    })
    expect(warn).not.toHaveBeenCalled()
  })

  test('passes other config errors through', async () => {
    await expect(
      resolveWith(() => Promise.reject(new SyntaxError('Unexpected token')), studio()).result,
    ).rejects.toThrow('Unexpected token')
  })

  test('ignores the studio settings in sanity.cli and warns about each one', async () => {
    const {result, warn} = resolveWith(
      () =>
        Promise.resolve({
          deployment: {appId: 'app-1', autoUpdates: false},
          reactCompiler: {transform: 'oxc'},
          vite: viteConfig,
        }),
      studio({reactCompiler: true}),
    )

    await expect(result).resolves.toStrictEqual({
      deployment: {appId: 'app-1', autoUpdates: true},
      reactCompiler: true,
    })
    expect(warn).toHaveBeenCalledTimes(3)
    expect(warn).toHaveBeenCalledWith(
      "`reactCompiler` is set in sanity.cli, but Blueprints mode doesn't use it. Set `reactCompiler` in the blueprint's defineStudio('studio') instead, which is what deploys use, or run with --no-blueprints.",
    )
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        '`vite` is set in sanity.cli, but Blueprints mode only uses it for schema extraction and the workbench manifest, not to build the studio.',
      ),
    )
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        "`deployment.autoUpdates` is set in sanity.cli, but Blueprints mode doesn't use it. Set `autoUpdates.enabled`",
      ),
    )
  })

  test('uses no vite config when only sanity.cli sets one, as deploys do', async () => {
    const {result, warn} = resolveWith(() => Promise.resolve({vite: viteConfig}), studio())

    await expect(result).resolves.toStrictEqual({deployment: {autoUpdates: true}})
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        '`vite` is set in sanity.cli, but Blueprints mode only uses it for schema extraction and the workbench manifest, not to build the studio.',
      ),
    )
  })

  test('ignores the deprecated top-level autoUpdates', async () => {
    const {result, warn} = resolveWith(
      () => Promise.resolve({autoUpdates: true}),
      studio({autoUpdates: {enabled: false}}),
    )

    await expect(result).resolves.toStrictEqual({deployment: {autoUpdates: false}})
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('`autoUpdates` is set in sanity.cli,'),
    )
  })

  test('keeps options that only sanity.cli has', async () => {
    const {result} = resolveWith(
      () => Promise.resolve({schemaExtraction: {enabled: true}, server: {port: 3334}}),
      studio({vite: viteConfig}),
    )

    await expect(result).resolves.toMatchObject({
      schemaExtraction: {enabled: true},
      server: {port: 3334},
      vite: viteConfig,
    })
  })
})
