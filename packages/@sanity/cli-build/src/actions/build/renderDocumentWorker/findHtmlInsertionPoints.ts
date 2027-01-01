import {type DefaultTreeAdapterTypes, parse} from 'parse5'

type Element = DefaultTreeAdapterTypes.Element
type ParentNode = DefaultTreeAdapterTypes.ParentNode

/**
 * String offsets in an HTML document where markup can be inserted.
 *
 * Only elements written in the source get offsets. Elements that the parser
 * adds on its own, such as an `<html>` or `<head>` the markup leaves out, do
 * not.
 *
 * @internal
 */
export interface HtmlInsertionPoints {
  head?: {
    /** Offset right after the `<meta charset>` tag in the head, if there is one. */
    afterCharsetMeta?: number
    /** Offset right after the `<head>` start tag. */
    afterStartTag: number
    /** Offset right before `</head>`, or where the parser closed the head if the tag is left out. */
    beforeEndTag: number
  }

  /** Offset right after the `<html>` start tag. */
  htmlAfterStartTag?: number
}

/**
 * Parses `html` with a spec-compliant parser and returns offsets for inserting
 * markup into it. Inserting at these offsets, rather than serializing a parsed
 * tree, leaves the rest of the document exactly as written.
 *
 * @internal
 */
export function findHtmlInsertionPoints(html: string): HtmlInsertionPoints {
  const document = parse(html, {sourceCodeLocationInfo: true})
  const htmlEl = findChildElement(document, 'html')
  const headEl = htmlEl && findChildElement(htmlEl, 'head')

  const htmlStartTag = htmlEl?.sourceCodeLocation?.startTag
  const headLocation = headEl?.sourceCodeLocation
  const headStartTag = headLocation?.startTag

  const points: HtmlInsertionPoints = {}
  if (htmlStartTag) {
    points.htmlAfterStartTag = htmlStartTag.endOffset
  }

  if (headEl && headLocation && headStartTag) {
    const charsetMeta = headEl.childNodes.find(
      (node): node is Element =>
        isElement(node) &&
        node.tagName === 'meta' &&
        node.attrs.some((attr) => attr.name === 'charset'),
    )

    points.head = {
      afterCharsetMeta: charsetMeta?.sourceCodeLocation?.endOffset,
      afterStartTag: headStartTag.endOffset,
      beforeEndTag: headLocation.endTag?.startOffset ?? headLocation.endOffset,
    }
  }

  return points
}

/**
 * Inserts `insertion` into `html` at `offset`.
 *
 * @internal
 */
export function insertAt(html: string, offset: number, insertion: string): string {
  return html.slice(0, offset) + insertion + html.slice(offset)
}

function findChildElement(parent: ParentNode, tagName: string): Element | undefined {
  return parent.childNodes.find(
    (node): node is Element => isElement(node) && node.tagName === tagName,
  )
}

function isElement(node: DefaultTreeAdapterTypes.ChildNode): node is Element {
  return 'tagName' in node
}
