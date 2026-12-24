import {describe, expect, test} from 'vitest'

import {findHtmlInsertionPoints, insertAt} from '../findHtmlInsertionPoints.js'

describe('findHtmlInsertionPoints', () => {
  test('finds the offsets around the <html> and <head> tags', () => {
    const html = '<html lang="en"><head><title>t</title></head><body></body></html>'
    const points = findHtmlInsertionPoints(html)

    expect(html.slice(0, points.htmlAfterStartTag)).toBe('<html lang="en">')
    expect(html.slice(0, points.head?.afterStartTag)).toBe('<html lang="en"><head>')
    expect(html.slice(points.head?.beforeEndTag)).toBe('</head><body></body></html>')
    expect(points.head?.afterCharsetMeta).toBeUndefined()
  })

  test('finds the end of the <meta charset> tag, whatever its case or closing style', () => {
    const html = '<html><head><meta name="a" content="b"/><meta charSet="utf-8"/></head></html>'

    expect(html.slice(0, findHtmlInsertionPoints(html).head?.afterCharsetMeta)).toBe(
      '<html><head><meta name="a" content="b"/><meta charSet="utf-8"/>',
    )
  })

  test('ignores a <meta charset> outside the head', () => {
    const html = '<html><head></head><body><meta charset="utf-8"></body></html>'

    expect(findHtmlInsertionPoints(html).head?.afterCharsetMeta).toBeUndefined()
  })

  test('uses the point where the parser closes a head without an end tag', () => {
    const html = '<html><head><title>t</title><body></body></html>'

    expect(html.slice(findHtmlInsertionPoints(html).head?.beforeEndTag)).toBe(
      '<body></body></html>',
    )
  })

  test('returns no offsets for elements the parser adds on its own', () => {
    expect(findHtmlInsertionPoints('<div>no head</div>')).toEqual({})
    expect(findHtmlInsertionPoints('<html><body></body></html>').head).toBeUndefined()
  })

  test('finds a <head> without an <html> start tag', () => {
    const html = '<head></head><body></body>'
    const points = findHtmlInsertionPoints(html)

    expect(points.htmlAfterStartTag).toBeUndefined()
    expect(points.head).toEqual({afterCharsetMeta: undefined, afterStartTag: 6, beforeEndTag: 6})
  })
})

describe('insertAt', () => {
  test('inserts a string at the offset', () => {
    expect(insertAt('<a></a>', 3, 'x')).toBe('<a>x</a>')
  })
})
