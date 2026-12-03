import {expect, test, vi} from 'vitest'

import {resolveProjectForCommand} from '../resolveProjectForCommand.js'

const {resolveCommandTarget} = vi.hoisted(() => ({resolveCommandTarget: vi.fn()}))

vi.mock('../resolveCommandTarget.js', () => ({resolveCommandTarget}))
vi.mock('../../../prompts/promptForProject.js', () => ({promptForProject: vi.fn()}))

const requiredPermissions = [{grant: 'read', permission: 'sanity.project.datasets'}] as const

test('uses the selected Blueprint mode for project-only targeting', async () => {
  const command = {
    getCliConfig: vi.fn(),
    getProjectId: vi.fn(),
    isUnattended: () => true,
  }
  resolveCommandTarget.mockResolvedValueOnce({projectId: 'selected'})

  await expect(
    resolveProjectForCommand(
      command,
      {project: 'selected'},
      [...requiredPermissions],
      'blueprints',
    ),
  ).resolves.toBe('selected')
  expect(resolveCommandTarget).toHaveBeenCalledWith({
    mode: 'blueprints',
    project: 'selected',
    requiredProjectPermissions: requiredPermissions,
    unattended: true,
  })
  expect(command.getCliConfig).not.toHaveBeenCalled()
  expect(command.getProjectId).not.toHaveBeenCalled()
})

test('uses classic project resolution if the resolved mode overrides the opt-in flag', async () => {
  const command = {
    getCliConfig: vi.fn(),
    getProjectId: vi.fn().mockResolvedValue('classic'),
    isUnattended: () => true,
  }

  await expect(
    resolveProjectForCommand(
      command,
      {'with-blueprints': true},
      [...requiredPermissions],
      'classic',
    ),
  ).resolves.toBe('classic')
  expect(command.getProjectId).toHaveBeenCalledExactlyOnceWith({fallback: expect.any(Function)})
})
