import {appendFileSync} from 'node:fs'

import {type Finding} from './types'

/**
 * Appends findings to the JSONL report `finalize` reads. Every worker appends to the same file:
 * each call is a single write in append mode, so lines from different workers don't interleave.
 */
export function writeFindings(reportPath: unknown, findings: Finding[]): void {
  if (typeof reportPath !== 'string' || !reportPath || findings.length === 0) return

  appendFileSync(reportPath, findings.map((finding) => `${JSON.stringify(finding)}\n`).join(''))
}
