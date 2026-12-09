import {JSDOM} from 'jsdom'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {addTimestampedImportMapScriptToHtml} from '../addTimestampImportMapScriptToHtml.js'

const baseHtml = '<html><head></head><body></body></html>'
const importMap = {
  imports: {sanity: 'https://sanity-cdn.com/v1/modules/sanity/default/%5E3.2.0/t1234567890'},
}

const importsScript = (map: object) =>
  `<script type="application/json" id="__imports">${JSON.stringify(map)}</script>`

function getInjectorScript(html: string): string {
  const scriptContent = html.match(
    /<script>(\s*\/\/ auto-generated script to add import map with timestamp[\s\S]*?)<\/script>/,
  )?.[1]
  if (!scriptContent) throw new Error('Injector script not found')
  return scriptContent
}

describe('addTimestampedImportMapScriptToHtml', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  test('does not modify html when no importMap is provided', () => {
    expect(addTimestampedImportMapScriptToHtml(baseHtml)).toBe(baseHtml)
  })

  test('injects import map JSON and timestamped import map injector script at the end of the head', () => {
    const html =
      '<html lang="en"><head><meta charSet="utf-8"/><title>Studio</title></head><body><div id="sanity"></div></body></html>'
    const result = addTimestampedImportMapScriptToHtml(html, importMap)

    expect(result).toBe(
      `<html lang="en"><head><meta charSet="utf-8"/><title>Studio</title>${importsScript(importMap)}<script>${getInjectorScript(result)}</script></head><body><div id="sanity"></div></body></html>`,
    )
  })

  test('rounds the runtime timestamp down to the current minute', () => {
    vi.useFakeTimers({now: 1_800_000_037_000, toFake: ['Date']})
    const scriptContent = getInjectorScript(
      addTimestampedImportMapScriptToHtml(baseHtml, importMap),
    )
    const dom = new JSDOM(
      `<script type="application/json" id="__imports">${JSON.stringify(importMap)}</script>`,
      {runScripts: 'outside-only'},
    )
    dom.window.Date.now = Date.now
    Object.defineProperty(dom.window.navigator, 'userAgent', {value: 'Firefox'})
    dom.window.eval(scriptContent)

    const runtimeImportMap = JSON.parse(
      dom.window.document.querySelector<HTMLScriptElement>('script[type="importmap"]')!
        .textContent!,
    )
    expect(runtimeImportMap.imports.sanity).toBe(
      'https://sanity-cdn.com/v1/modules/sanity/default/%5E3.2.0/t1800000000',
    )
    expect(
      dom.window.document.querySelector<HTMLLinkElement>('link[rel="modulepreload"]')!.href,
    ).toBe(runtimeImportMap.imports.sanity)
  })

  test('includes CSS URLs as a css array in the __imports JSON if provided', () => {
    const cssUrls = [
      'https://sanity-cdn.com/v1/modules/sanity/default/%5E3.2.0/t1234567890/index.css',
      'https://sanity-cdn.com/v1/modules/@sanity__vision/default/%5E3.2.0/t1234567890/index.css',
    ]

    expect(addTimestampedImportMapScriptToHtml(baseHtml, importMap, cssUrls)).toContain(
      importsScript({...importMap, css: cssUrls}),
    )
  })

  test('leaves the css array out when there are no CSS URLs', () => {
    expect(addTimestampedImportMapScriptToHtml(baseHtml, importMap, [])).toContain(
      importsScript(importMap),
    )
  })

  test('requests CDN stylesheets in CORS mode, like the import map modules', () => {
    const cssUrls = [
      'https://sanity-cdn.com/v1/modules/sanity/default/%5E3.2.0/t1234567890/index.css',
      'https://example.com/custom.css',
    ]
    const scriptContent = getInjectorScript(
      addTimestampedImportMapScriptToHtml(baseHtml, importMap, cssUrls),
    )
    const dom = new JSDOM(
      `<script type="application/json" id="__imports">${JSON.stringify({...importMap, css: cssUrls})}</script>`,
      {runScripts: 'outside-only'},
    )
    dom.window.eval(scriptContent)

    const links = [
      ...dom.window.document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
    ].map((link) => ({crossOrigin: link.crossOrigin, href: link.href}))
    expect(links).toEqual([
      {
        crossOrigin: 'anonymous',
        href: expect.stringMatching(
          /^https:\/\/sanity-cdn\.com\/v1\/modules\/sanity\/default\/%5E3\.2\.0\/t\d+\/index\.css$/,
        ),
      },
      {crossOrigin: null, href: 'https://example.com/custom.css'},
    ])
  })

  test('wraps markup without an <html> element', () => {
    const result = addTimestampedImportMapScriptToHtml(
      '<head><title>t</title></head><body></body>',
      importMap,
    )

    expect(result).toBe(
      `<html><head><title>t</title>${importsScript(importMap)}<script>${getInjectorScript(result)}</script></head><body></body></html>`,
    )
  })

  test('adds a <head> when the markup has none', () => {
    const result = addTimestampedImportMapScriptToHtml('<html><body></body></html>', importMap)

    expect(result).toBe(
      `<html><head>${importsScript(importMap)}<script>${getInjectorScript(result)}</script></head><body></body></html>`,
    )
  })

  test('adds both <html> and <head> to a bare fragment', () => {
    const result = addTimestampedImportMapScriptToHtml('<div>app</div>', importMap)

    expect(result).toBe(
      `<html><head>${importsScript(importMap)}<script>${getInjectorScript(result)}</script></head><div>app</div></html>`,
    )
  })
})
