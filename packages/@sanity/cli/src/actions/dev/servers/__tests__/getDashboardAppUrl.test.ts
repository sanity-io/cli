import {describe, expect, test, vi} from 'vitest'

import {setupFetchStub} from '../../__tests__/testHelpers.js'
import {getDashboardAppURL} from '../getDashboardAppUrl.js'

describe('#getDashboardAppUrl', () => {
  const mockFetch = setupFetchStub()

  test.each([false, true])('uses the resolved protocol for HTTPS=%s', async (https) => {
    mockFetch.mockResolvedValue({ok: false, statusText: 'Unavailable'})

    const result = await getDashboardAppURL({https, organizationId: 'org-123'})
    const url = `${https ? 'https' : 'http'}://localhost:3333`

    expect(new URL(mockFetch.mock.calls[0][0]).searchParams.get('url')).toBe(url)
    expect(new URL(result).searchParams.get('dev')).toBe(url)
  })

  test.each(['::1', '[::1]'])('includes a valid dev URL for %s', async (httpHost) => {
    mockFetch.mockResolvedValue({ok: false, statusText: 'Unavailable'})

    const result = await getDashboardAppURL({httpHost, organizationId: 'org-123'})

    expect(new URL(mockFetch.mock.calls[0][0]).searchParams.get('url')).toBe('http://[::1]:3333')
    expect(new URL(result).searchParams.get('dev')).toBe('http://[::1]:3333')
  })

  test('should send default dashboard app url if fetch timesout', async () => {
    mockFetch.mockImplementation(
      (_url, {signal}) =>
        new Promise((resolve, reject) => {
          const timeout = setTimeout(
            () => resolve({json: () => ({url: 'https://custom.url'}), ok: true}),
            6000,
          )
          signal.addEventListener('abort', () => {
            clearTimeout(timeout)
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
    )

    const promise = getDashboardAppURL({
      httpHost: 'localhost',
      httpPort: 3333,
      organizationId: 'org-123',
    })

    await vi.advanceTimersByTimeAsync(5000)

    const result = await promise

    expect(result).toBe('https://www.sanity.io/@org-123?dev=http%3A%2F%2Flocalhost%3A3333')
  })

  test('should send default dashboard app url if fetch fails', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      statusText: 'Internal Server Error',
    })

    const result = await getDashboardAppURL({
      httpHost: 'localhost',
      httpPort: 3333,
      organizationId: 'org-456',
    })

    expect(result).toBe('https://www.sanity.io/@org-456?dev=http%3A%2F%2Flocalhost%3A3333')
  })

  test('should send default url if body does not return url', async () => {
    mockFetch.mockResolvedValue({
      json: () => Promise.resolve({}),
      ok: true,
    })

    const result = await getDashboardAppURL({
      httpHost: 'localhost',
      httpPort: 3333,
      organizationId: 'org-789',
    })

    expect(result).toBe('https://www.sanity.io/@org-789?dev=http%3A%2F%2Flocalhost%3A3333')
  })

  test('sends back dashboard app url when successful', async () => {
    mockFetch.mockResolvedValue({
      json: () => Promise.resolve({url: 'https://custom-dashboard.sanity.io/@org-789?dev=test'}),
      ok: true,
    })

    const result = await getDashboardAppURL({
      httpHost: 'localhost',
      httpPort: 3333,
      organizationId: 'org-789',
    })

    expect(result).toBe('https://custom-dashboard.sanity.io/@org-789?dev=test')
  })
})
