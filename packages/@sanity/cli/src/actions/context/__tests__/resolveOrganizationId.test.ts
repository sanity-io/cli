import {afterEach, describe, expect, test, vi} from 'vitest'

import {StackLinkReadError} from '../../../util/stackLinkError.js'
import {MissingOrganizationError, resolveOrganizationId} from '../resolveOrganizationId.js'

const mockPromptForOrganization = vi.hoisted(() => vi.fn())
const mockGetCheckoutBlueprint = vi.hoisted(() => vi.fn())

vi.mock('../../../prompts/promptForOrganization.js', () => ({
  promptForOrganization: mockPromptForOrganization,
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({
  getCheckoutBlueprint: mockGetCheckoutBlueprint,
}))

describe('resolveOrganizationId', () => {
  afterEach(() => {
    vi.clearAllMocks()
    mockGetCheckoutBlueprint.mockReset()
  })

  test('prefers the flag value', async () => {
    await expect(
      resolveOrganizationId({
        configuredOrganizationId: 'org-from-config',
        flagOrganizationId: 'org-from-flag',
        unattended: true,
      }),
    ).resolves.toBe('org-from-flag')
    expect(mockPromptForOrganization).not.toHaveBeenCalled()
  })

  test('falls back to the configured organization', async () => {
    await expect(
      resolveOrganizationId({
        configuredOrganizationId: 'org-from-config',
        flagOrganizationId: undefined,
        unattended: true,
      }),
    ).resolves.toBe('org-from-config')
  })

  const blueprintOptions = {
    configuredOrganizationId: 'org-from-config',
    flagOrganizationId: undefined,
    mode: 'blueprints' as const,
    unattended: true,
  }

  test.each([
    {expected: 'org-from-link', link: {scopeId: 'org-from-link', scopeType: 'organization'}},
    {expected: 'org-from-config', link: {scopeId: 'project-from-link', scopeType: 'project'}},
    {expected: 'org-from-config', link: undefined},
  ])('resolves $expected when a configured fallback is allowed', async ({expected, link}) => {
    mockGetCheckoutBlueprint.mockReturnValueOnce(link)
    await expect(
      resolveOrganizationId({...blueprintOptions, allowConfiguredOrganizationFallback: true}),
    ).resolves.toBe(expected)
  })

  test('requires an organization link when a configured fallback is disabled', async () => {
    mockGetCheckoutBlueprint.mockReturnValueOnce({
      scopeId: 'project-from-link',
      scopeType: 'project',
    })
    await expect(resolveOrganizationId(blueprintOptions)).rejects.toBeInstanceOf(
      MissingOrganizationError,
    )
  })

  test('reports an incomplete link even when a configured fallback is allowed', async () => {
    mockGetCheckoutBlueprint.mockReturnValueOnce({
      directory: process.cwd(),
      incompleteLink: true,
      missing: ['stackId'],
    })

    await expect(
      resolveOrganizationId({...blueprintOptions, allowConfiguredOrganizationFallback: true}),
    ).rejects.toMatchObject({
      message: expect.stringContaining('needs a valid `stackId`'),
      oclif: {exit: 2},
    })
  })

  test('uses an explicit organization without reading the Blueprint link', async () => {
    await expect(
      resolveOrganizationId({...blueprintOptions, flagOrganizationId: 'org-from-flag'}),
    ).resolves.toBe('org-from-flag')
    expect(mockGetCheckoutBlueprint).not.toHaveBeenCalled()
  })

  test('reports an unreadable link even when a configured fallback is allowed', async () => {
    mockGetCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('private JSON excerpt')},
        process.cwd(),
      )
    })
    await expect(
      resolveOrganizationId({...blueprintOptions, allowConfiguredOrganizationFallback: true}),
    ).rejects.toMatchObject({
      message: expect.stringMatching(/contains invalid JSON.*--organization/),
      oclif: {exit: 2},
    })
  })

  test('throws MissingOrganizationError when unattended and unresolved', async () => {
    await expect(
      resolveOrganizationId({
        configuredOrganizationId: undefined,
        flagOrganizationId: undefined,
        unattended: true,
      }),
    ).rejects.toBeInstanceOf(MissingOrganizationError)
    expect(mockPromptForOrganization).not.toHaveBeenCalled()
  })

  test('prompts when interactive and unresolved', async () => {
    mockPromptForOrganization.mockResolvedValue('org-from-prompt')

    await expect(
      resolveOrganizationId({
        configuredOrganizationId: undefined,
        flagOrganizationId: undefined,
        unattended: false,
      }),
    ).resolves.toBe('org-from-prompt')
  })
})
