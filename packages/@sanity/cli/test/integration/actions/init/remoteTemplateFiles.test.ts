import {mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {create} from 'tar'
import {expect, test, vi} from 'vitest'

import {
  applyEnvVariables,
  downloadAndExtractRepo,
  getEnvTemplateTokenRequirements,
  tryApplyPackageName,
} from '../../../../src/actions/init/remoteTemplate.js'

test.skipIf(process.platform === 'win32')(
  'extracts template files while skipping links',
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sanity-archive-links-'))
    const source = join(directory, 'example-main')
    const output = join(directory, 'output')
    try {
      await mkdir(source)
      await mkdir(output)
      await writeFile(join(source, 'README.md'), 'example template')
      await symlink('README.md', join(source, 'readme-alias.md'))
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(new Response(create({cwd: directory}, ['example-main']))),
      )

      await expect(
        downloadAndExtractRepo(output, {
          branch: 'main',
          filePath: '',
          name: 'example',
          username: 'sanity-io',
        }),
      ).resolves.toBe(1)

      await expect(readdir(output)).resolves.toEqual(['README.md'])
    } finally {
      vi.unstubAllGlobals()
      await rm(directory, {force: true, recursive: true})
    }
  },
)

test('checks the selected env destination only when the template provides an env file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'sanity-template-env-'))
  try {
    const destination = join(directory, '.env.local')
    await mkdir(destination)
    await expect(getEnvTemplateTokenRequirements(directory, '.env.local')).resolves.toEqual({
      read: false,
      write: false,
    })

    await writeFile(
      join(directory, '.env.template'),
      'SANITY_API_READ_TOKEN=\nSANITY_API_WRITE_TOKEN=',
    )
    await expect(getEnvTemplateTokenRequirements(directory, '.env.local')).rejects.toThrow(
      `Cannot use a linked or non-regular template file at ${destination}`,
    )
    await expect(getEnvTemplateTokenRequirements(directory, '.env')).resolves.toEqual({
      read: true,
      write: true,
    })

    const gitignore = join(directory, '.gitignore')
    await mkdir(gitignore)
    await expect(getEnvTemplateTokenRequirements(directory, '.env')).rejects.toThrow(
      `Cannot use a linked or non-regular template file at ${gitignore}`,
    )
    await writeFile(join(directory, '.env.template'), 'SANITY_PROJECT_ID=')
    await expect(getEnvTemplateTokenRequirements(directory, '.env')).resolves.toEqual({
      read: false,
      write: false,
    })
  } finally {
    await rm(directory, {force: true, recursive: true})
  }
})

test.skipIf(process.platform === 'win32')(
  'leaves existing environment and manifest links intact',
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sanity-template-links-'))
    try {
      const placeholder = '{"name":"example"}'
      await writeFile(join(directory, 'example.json'), placeholder)
      await symlink('example.json', join(directory, 'package.json'))
      await symlink('example.json', join(directory, '.env'))
      await writeFile(join(directory, '.env.template'), 'SANITY_PROJECT_ID=')

      await expect(
        applyEnvVariables(directory, {dataset: 'production', projectId: 'example'}),
      ).rejects.toThrow('Failed to set environment variables')
      await expect(tryApplyPackageName(directory, 'different')).resolves.toBeUndefined()
      await expect(readFile(join(directory, 'example.json'), 'utf8')).resolves.toBe(placeholder)
    } finally {
      await rm(directory, {force: true, recursive: true})
    }
  },
)
