import {styleText} from 'node:util'

import {getGlobalCliClient} from '@sanity/cli-core'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {defineDashboard} from '../../../defineApp.js'
import {workbenchCliConfig} from '../../dev/__tests__/devTestHelpers.js'
import {startBuildSummary} from '../buildSummary.js'

vi.mock(import('@sanity/cli-core'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalCliClient: vi.fn(),
}))

const mockRequest = vi.fn()

beforeEach(() => {
  mockRequest.mockImplementation(async ({url}: {url: string}) => {
    if (url === '/organizations/org-123') return {name: 'Acme'}
    if (url === '/organizations/org-123/applications/test-app') {
      return {activeDeployment: {createdAt: '2026-05-12T10:00:00.000Z', deployedBy: 'user-1'}}
    }
    if (url === '/users/user-1') return {displayName: 'Jules'}
    throw new Error(`Unexpected request ${url}`)
  })
  vi.mocked(getGlobalCliClient).mockResolvedValue({request: mockRequest} as never)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('startBuildSummary', () => {
  test('lists the organization, app, and deployed version of a Dashboard app build', async () => {
    const summarize = startBuildSummary({cliConfig: workbenchCliConfig(), isApp: true})

    const summary = await summarize!()

    expect(summary).toMatch(/^\n {2}Test App built in \d+\.\ds\n/)
    expect(summary).toContain(
      [
        '    Organization  Acme',
        '    App           Test App',
        `    Version       local build ${styleText('dim', '· deployed May 12, 2026 by Jules')}`,
        '',
      ].join('\n'),
    )
  })

  test('names a dashboard configuration build without an app row', async () => {
    const summarize = startBuildSummary({
      cliConfig: {app: defineDashboard({organizationId: 'org-123', src: './src/dashboard.ts'})},
      isApp: true,
    })

    const summary = await summarize!()

    expect(summary).toContain('Dashboard configuration built in')
    expect(summary).toContain('\n    Organization  Acme\n')
    expect(summary).not.toContain('App ')
  })

  test('prints nothing for a project outside the Dashboard', () => {
    expect(startBuildSummary({cliConfig: {app: {organizationId: 'org-123'}}, isApp: true})).toBe(
      undefined,
    )
    expect(mockRequest).not.toHaveBeenCalled()
  })
})
