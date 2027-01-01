/**
 * A kind of secret the build looks for.
 *
 * @internal
 */
export interface SecretPattern {
  /** Human-readable name with its article, used in warnings: "an npm token". */
  name: string
  /** Matches the secret. Must not use the `g` or `y` flags. */
  pattern: RegExp

  /**
   * Whether the pattern is only trusted inside a string literal when scanning
   * JavaScript output. Set this for patterns without a distinctive prefix, so
   * runs of characters in minified code or base64 data don't match.
   */
  stringLiteralOnly?: boolean
}

/**
 * High-confidence patterns only: each one has a distinctive prefix or shape,
 * so it rarely matches code, hashes or base64 data in a bundle. Values that are
 * meant to be public (Stripe publishable keys, Firebase/Google API keys,
 * Supabase anon keys) are deliberately left out.
 *
 * Shapes follow the token formats the providers document, and the rules in
 * gitleaks (https://github.com/gitleaks/gitleaks) for the same providers.
 *
 * @internal
 */
export const secretPatterns: SecretPattern[] = [
  {
    name: 'a Sanity API token',
    pattern: /\bsk[A-Za-z0-9]{60,}\b/,
    stringLiteralOnly: true,
  },
  {
    name: 'a private key',
    // Header, key material and footer. The header alone is a common string constant in
    // PEM and crypto libraries. Newlines may be escaped (`\n`) in bundled code, and
    // traditional encrypted keys add `Proc-Type:` and `DEK-Info:` lines.
    pattern:
      /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----[A-Za-z0-9+/=\s\\:,-]{64,}?-----END (?:[A-Z]+ )?PRIVATE KEY-----/,
  },
  {
    name: 'a GitHub token',
    // Installation tokens (`ghs_`, including Actions' GITHUB_TOKEN) can be longer and
    // contain `_`, `.` and `-`.
    pattern:
      /\b(?:gh[opur]_[A-Za-z0-9]{36}\b|ghs_[A-Za-z0-9_.-]{36,}|github_pat_[A-Za-z0-9_]{82}\b)/,
  },
  {
    name: 'an AWS access key',
    pattern: /\b(?:AKIA|ASIA)[A-Z2-7]{16}\b/,
  },
  {
    name: 'a Stripe secret key',
    pattern: /\b[rs]k_live_[A-Za-z0-9]{20,}\b/,
  },
  {
    name: 'a Slack token',
    pattern: /\bxox[abeposr]-[A-Za-z0-9-]{10,}\b/,
  },
  {
    name: 'an Anthropic API key',
    pattern: /\bsk-ant-(?:api|admin)\d{2}-[A-Za-z0-9_-]{80,}/,
  },
  {
    name: 'an OpenAI API key',
    pattern: /\bsk-(?:(?:proj|svcacct|admin)-)?[A-Za-z0-9_-]{20,}T3BlbkFJ[A-Za-z0-9_-]{20,}/,
  },
  {
    name: 'an npm token',
    pattern: /\bnpm_[A-Za-z0-9]{36}\b/,
  },
]
