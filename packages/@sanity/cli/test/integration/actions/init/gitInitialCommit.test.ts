import {execFileSync} from 'node:child_process'
import {mkdir, mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {expect, test, vi} from 'vitest'

import {tryGitInit} from '../../../../src/actions/init/git.js'
import {applyEnvVariables} from '../../../../src/actions/init/remoteTemplate.js'

test('initial Git commit leaves the generated env files in the working tree', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'sanity-git-init-'))
  const workspace = join(directory, 'workspace')
  const project = join(workspace, 'project[1]')
  const template = join(directory, 'git-template')

  try {
    await mkdir(project, {recursive: true})
    await mkdir(template)
    vi.stubEnv('GIT_CONFIG_GLOBAL', join(directory, 'gitconfig'))
    vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1')
    vi.stubEnv('GIT_TEMPLATE_DIR', template)
    vi.stubEnv('GIT_AUTHOR_NAME', 'Example Developer')
    vi.stubEnv('GIT_AUTHOR_EMAIL', 'developer@example.com')
    vi.stubEnv('GIT_COMMITTER_NAME', 'Example Developer')
    vi.stubEnv('GIT_COMMITTER_EMAIL', 'developer@example.com')

    const generated = join(project, '.env.local')
    await writeFile(join(workspace, 'README.md'), 'example workspace')
    await writeFile(join(workspace, '.env.template'), 'SANITY_API_READ_TOKEN=')
    await writeFile(join(workspace, '.gitignore'), '/.env\n!/.env')
    await writeFile(join(project, '.env.template'), 'SANITY_API_WRITE_TOKEN=')
    await writeFile(join(project, '.gitignore'), '/.env.local\r\n!/.env.local')
    const rootEnv = join(workspace, '.env')
    await writeFile(rootEnv, 'EXAMPLE=old', {mode: 0o644})
    await applyEnvVariables(workspace, {
      dataset: 'production',
      projectId: 'example',
      readToken: 'example-read-token',
    })
    await applyEnvVariables(
      project,
      {dataset: 'production', projectId: 'example', writeToken: 'example-write-token'},
      '.env.local',
    )

    if (process.platform !== 'win32') {
      expect((await stat(rootEnv)).mode & 0o777).toBe(0o600)
    }

    expect(tryGitInit(workspace, 'Initial commit')).toBe(true)
    const committedFiles = execFileSync('git', ['ls-tree', '-r', '--name-only', 'HEAD'], {
      cwd: workspace,
      encoding: 'utf8',
    })
      .trim()
      .split('\n')
    expect(committedFiles).toEqual([
      '.env.template',
      '.gitignore',
      'README.md',
      'project[1]/.env.template',
      'project[1]/.gitignore',
    ])
    expect(
      execFileSync('git', ['check-ignore', '.env', 'project[1]/.env.local'], {
        cwd: workspace,
        encoding: 'utf8',
      }).trim(),
    ).toBe('.env\nproject[1]/.env.local')
    await expect(readFile(generated, 'utf8')).resolves.toBe(
      'SANITY_API_WRITE_TOKEN=example-write-token',
    )
  } finally {
    vi.unstubAllEnvs()
    await rm(directory, {force: true, recursive: true})
  }
})
