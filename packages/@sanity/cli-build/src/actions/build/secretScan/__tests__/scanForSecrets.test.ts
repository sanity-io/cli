import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, relative} from 'node:path'
import {stripVTControlCharacters} from 'node:util'

import {type Output} from '@sanity/cli-core/types'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {
  findSecrets,
  scanBuildOutputForSecrets,
  warnAboutSecretEnvironmentVariables,
  warnAboutSecretsInBuildOutput,
} from '../scanForSecrets.js'

// Fake secrets are assembled at runtime so that this file doesn't trip secret
// scanners itself.
const fake = {
  anthropic: ['sk-ant-', 'api03-', 'a'.repeat(90)].join(''),
  aws: ['AKIA', 'BCDEFGHIJKLMNOPQ'].join(''),
  github: ['gh', 'p_', 'a'.repeat(36)].join(''),
  githubFineGrained: ['github', '_pat_', 'a'.repeat(82)].join(''),
  githubInstallation: ['gh', 's_', 'a'.repeat(20), '_b.c-', 'd'.repeat(40)].join(''),
  npm: ['np', 'm_', 'a'.repeat(36)].join(''),
  openai: ['sk-', 'proj-', 'a'.repeat(24), 'T3BlbkFJ', 'b'.repeat(24)].join(''),
  privateKey: [
    '-----BEGIN ',
    'RSA PRIVATE KEY-----\n',
    'MIIEow'.repeat(12),
    '\n-----END ',
    'RSA PRIVATE KEY-----',
  ].join(''),
  privateKey2: [
    '-----BEGIN ',
    'RSA PRIVATE KEY-----\n',
    'MIIEpA'.repeat(12),
    '\n-----END ',
    'RSA PRIVATE KEY-----',
  ].join(''),
  privateKeyEncrypted: [
    '-----BEGIN ',
    'RSA PRIVATE KEY-----\n',
    'Proc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,0123456789ABCDEF\n\n',
    'MIIEow'.repeat(12),
    '\n-----END ',
    'RSA PRIVATE KEY-----',
  ].join(''),
  sanity: ['s', 'k', 'a1B2'.repeat(20)].join(''),
  slack: ['xo', 'xb-', '1234567890-abcdef'].join(''),
  stripe: ['sk', '_live_', 'a'.repeat(24)].join(''),
}

function createMockOutput() {
  const error = vi.fn()
  const warn = vi.fn()
  const output = {error, log: vi.fn(), warn} as unknown as Output
  // Messages may be colored when the test run has a TTY or FORCE_COLOR, so compare plain text.
  const errors = () =>
    error.mock.calls.map(([message, options]) => [
      stripVTControlCharacters(message as string),
      options,
    ])
  const warnings = () =>
    warn.mock.calls.map(([message]) => stripVTControlCharacters(message as string))
  return {errors, output, warnings}
}

describe('findSecrets', () => {
  test.each([
    ['a Sanity API token', fake.sanity],
    ['a private key', fake.privateKey],
    ['a private key', fake.privateKeyEncrypted],
    ['a GitHub token', fake.github],
    ['a GitHub token', fake.githubFineGrained],
    ['a GitHub token', fake.githubInstallation],
    ['an AWS access key', fake.aws],
    ['a Stripe secret key', fake.stripe],
    ['a Slack token', fake.slack],
    ['an Anthropic API key', fake.anthropic],
    ['an OpenAI API key', fake.openai],
    ['an npm token', fake.npm],
  ])('finds %s', (patternName, value) => {
    expect(findSecrets(value)).toContainEqual({patternName, value})
  })

  test.each([
    ['a project ID', 'abc123de'],
    ['a dataset name', 'production'],
    ['a Stripe publishable key', ['pk', '_live_', 'a'.repeat(24)].join('')],
    ['a Google API key', ['AIza', 'a'.repeat(35)].join('')],
    ["AWS's documented example key", ['AKIA', 'IOSFODNN7EXAMPLE'].join('')],
    ['a private key header without key material', ['-----BEGIN ', 'PRIVATE KEY-----'].join('')],
  ])('ignores %s', (_label, value) => {
    expect(findSecrets(value)).toEqual([])
  })

  test('matches a Sanity API token in code only inside a string literal', () => {
    expect(findSecrets(`const token = "${fake.sanity}"`, {inStringLiteral: true})).toEqual([
      {patternName: 'a Sanity API token', value: fake.sanity},
    ])
    expect(
      findSecrets(`data:font/woff2;base64,AAAA+${fake.sanity}+BBBB`, {inStringLiteral: true}),
    ).toEqual([])
  })

  test.each([
    ['an Authorization header', (token: string) => `headers:{Authorization:"Bearer ${token}"}`],
    ['a query string', (token: string) => `fetch('https://example.com/api?token=${token}&x=1')`],
    ['a key-value string', (token: string) => `const config = "token:${token}"`],
    ['a spaced assignment', (token: string) => `const config = "token = ${token}"`],
    [
      'a multiline template literal',
      (token: string) =>
        ['const request = `', '  Authorization: Bearer ' + token, '  Accept: */*', '`'].join('\n'),
    ],
  ])('matches a Sanity API token inside a longer string literal: %s', (_label, code) => {
    expect(findSecrets(code(fake.sanity), {inStringLiteral: true})).toEqual([
      {patternName: 'a Sanity API token', value: fake.sanity},
    ])
  })

  test.each([
    [
      'wrapped in a template literal',
      (run: string) => ['const data = `QUJD', run, 'REVG`'].join('\n'),
    ],
    [
      'wrapped and indented',
      (run: string) => ['const data = `', '    QUJD', '    ' + run, '`'].join('\n'),
    ],
    [
      'wrapped in an HTML attribute',
      (run: string) => ['<img src="data:image/png;base64,QUJD', run, '">'].join('\n'),
    ],
  ])('does not match a Sanity API token-like line in wrapped base64: %s', (_label, code) => {
    expect(findSecrets(code(fake.sanity), {inStringLiteral: true})).toEqual([])
  })

  test('does not match a Sanity API token-like run inside quoted base64 data', () => {
    const dataUri = `url("data:font/woff2;base64,AAAA+${fake.sanity}+BBBB")`

    expect(findSecrets(dataUri, {inStringLiteral: true})).toEqual([])
  })

  test('matches a Sanity API token in a string literal with escaped quotes, as in source maps', () => {
    const sourceMap = JSON.stringify({sourcesContent: [`const token = "${fake.sanity}"`]})

    expect(findSecrets(sourceMap, {inStringLiteral: true})).toEqual([
      {patternName: 'a Sanity API token', value: fake.sanity},
    ])
  })

  test('matches a private key with escaped newlines, as in bundled code', () => {
    const bundled = `const key = ${JSON.stringify(fake.privateKey)}`

    expect(findSecrets(bundled, {inStringLiteral: true})).toEqual([
      {patternName: 'a private key', value: fake.privateKey.replaceAll('\n', '\\n')},
    ])
  })

  test('matches prefixed tokens in code outside string literals', () => {
    expect(findSecrets(`fetch(url,{auth:${fake.github}})`, {inStringLiteral: true})).toEqual([
      {patternName: 'a GitHub token', value: fake.github},
    ])
  })
})

describe('warnAboutSecretEnvironmentVariables', () => {
  test('warns about a variable whose value looks like a secret', () => {
    const {output, warnings} = createMockOutput()

    const reported = warnAboutSecretEnvironmentVariables(
      output,
      {SANITY_STUDIO_API: fake.sanity},
      'studio',
    )

    expect(warnings()).toEqual([
      'The environment variable SANITY_STUDIO_API looks like it contains a Sanity API token. This will be included in the JavaScript bundle, which is served publicly. Remove it from this variable, and revoke it if the studio has previously been deployed with it. If the deployment is private and this was intentional, add SANITY_STUDIO_API to secretScan.allowEnvironmentVariables in sanity.cli.ts to not see this warning again.',
    ])
    expect(reported).toEqual(new Set([fake.sanity]))
  })

  test.each([
    'SANITY_APP_TOKEN',
    'SANITY_APP_DB_PASSWORD',
    'SANITY_APP_SECRET',
    'SANITY_APP_SIGNING_PRIVATE_KEY',
  ])('warns about %s based on its name', (key) => {
    const {output, warnings} = createMockOutput()

    const reported = warnAboutSecretEnvironmentVariables(output, {[key]: 'hunter2'}, 'app')

    expect(warnings()).toEqual([
      `The environment variable ${key} may contain a secret, based on its name. Its value will be included in the JavaScript bundle, which is served publicly. If it holds a secret, remove it from this variable, and revoke it if the app has previously been deployed with it. If the deployment is private and this was intentional, add ${key} to secretScan.allowEnvironmentVariables in sanity.cli.ts to not see this warning again.`,
    ])
    expect(reported).toEqual(new Set())
  })

  test('ignores ordinary variables, empty values and names that only contain a secret-like word', () => {
    const {output, warnings} = createMockOutput()

    warnAboutSecretEnvironmentVariables(
      output,
      {
        SANITY_STUDIO_DATASET: 'production',
        SANITY_STUDIO_PROJECT_ID: 'abc123de',
        SANITY_STUDIO_TOKEN: '',
        SANITY_STUDIO_TOKENIZER: 'whitespace',
      },
      'studio',
    )

    expect(warnings()).toEqual([])
  })

  test('skips allowed variables but returns their secret values', () => {
    const {output, warnings} = createMockOutput()

    const known = warnAboutSecretEnvironmentVariables(
      output,
      {SANITY_STUDIO_INTERNAL_TOKEN: fake.sanity, SANITY_STUDIO_PASSWORD: 'hunter2'},
      'studio',
      {allowedKeys: ['SANITY_STUDIO_INTERNAL_TOKEN', 'SANITY_STUDIO_PASSWORD']},
    )

    expect(warnings()).toEqual([])
    expect(known).toEqual(new Set([fake.sanity]))
  })

  test('colors the variable name cyan when colors are on', () => {
    vi.stubEnv('FORCE_COLOR', '1')
    vi.stubEnv('NO_COLOR', '')
    const warn = vi.fn()

    warnAboutSecretEnvironmentVariables(
      {error: vi.fn(), log: vi.fn(), warn} as unknown as Output,
      {SANITY_STUDIO_API: fake.sanity},
      'studio',
    )
    vi.unstubAllEnvs()

    expect(warn.mock.calls[0][0]).toContain('\u001B[36mSANITY_STUDIO_API\u001B[39m')
  })

  describe("with onDetect: 'fail'", () => {
    test('fails on a value that looks like a secret', () => {
      const {errors, output, warnings} = createMockOutput()

      warnAboutSecretEnvironmentVariables(output, {SANITY_STUDIO_API: fake.sanity}, 'studio', {
        onDetect: 'fail',
      })

      expect(warnings()).toEqual([])
      expect(errors()).toEqual([
        [
          'The environment variable SANITY_STUDIO_API looks like it contains a Sanity API token. This will be included in the JavaScript bundle, which is served publicly. Remove it from this variable, and revoke it if the studio has previously been deployed with it. If the deployment is private and this was intentional, add SANITY_STUDIO_API to secretScan.allowEnvironmentVariables in sanity.cli.ts to build anyway.',
          {exit: 1},
        ],
      ])
    })

    test('only warns about names, and warns before failing on values', () => {
      const {errors, output, warnings} = createMockOutput()

      warnAboutSecretEnvironmentVariables(
        output,
        {SANITY_STUDIO_API: fake.sanity, SANITY_STUDIO_PREVIEW_TOKEN: 'b'},
        'studio',
        {onDetect: 'fail'},
      )

      expect(warnings()).toHaveLength(1)
      expect(warnings()[0]).toContain(
        'The environment variable SANITY_STUDIO_PREVIEW_TOKEN may contain a secret',
      )
      expect(warnings()[0]).toContain('to not see this warning again')
      expect(errors()).toHaveLength(1)
      expect(errors()[0][0]).toContain(
        'The environment variable SANITY_STUDIO_API looks like it contains',
      )
    })

    test('does not fail when only names suggest secrets', () => {
      const {errors, output, warnings} = createMockOutput()

      warnAboutSecretEnvironmentVariables(output, {SANITY_STUDIO_PREVIEW_TOKEN: 'b'}, 'studio', {
        onDetect: 'fail',
      })

      expect(warnings()).toHaveLength(1)
      expect(errors()).toEqual([])
    })
  })

  test('lists several findings in one warning, in the order of the variable names', () => {
    const {output, warnings} = createMockOutput()

    warnAboutSecretEnvironmentVariables(
      output,
      Object.fromEntries([
        ['SANITY_STUDIO_PREVIEW_TOKEN', 'b'],
        ['SANITY_STUDIO_API', fake.sanity],
      ]),
      'studio',
    )

    expect(warnings()).toEqual([
      [
        'These environment variables look like they contain secrets. Their values will be included in the JavaScript bundle, which is served publicly:',
        '  - SANITY_STUDIO_API: a Sanity API token',
        '  - SANITY_STUDIO_PREVIEW_TOKEN: may contain a secret, based on its name',
        'Remove the secrets from these variables, and revoke them if the studio has previously been deployed with them. If the deployment is private and this was intentional, add the variables to secretScan.allowEnvironmentVariables in sanity.cli.ts to not see this warning again.',
      ].join('\n'),
    ])
  })
})

describe('scanning the build output', () => {
  let outputDir: string

  beforeEach(async () => {
    outputDir = await mkdtemp(join(tmpdir(), 'secret-scan-'))
    await mkdir(join(outputDir, 'static'))
  })

  afterEach(async () => {
    await rm(outputDir, {force: true, recursive: true})
  })

  test('lists the files with secrets and the kinds found in each', async () => {
    await writeFile(join(outputDir, 'index.html'), '<html></html>')
    await writeFile(
      join(outputDir, 'static', 'app.js'),
      `const a="${fake.sanity}";const b="${fake.github}";const c="${fake.github}"`,
    )
    await writeFile(
      join(outputDir, 'static', 'app.js.map'),
      JSON.stringify({sources: [fake.stripe]}),
    )

    const findings = await scanBuildOutputForSecrets(outputDir)

    expect(findings).toEqual(
      new Map([
        [join('static', 'app.js'), ['a Sanity API token', 'a GitHub token']],
        [join('static', 'app.js.map'), ['a Stripe secret key']],
      ]),
    )
  })

  test('skips binary files, files over the size limit and ignored values', async () => {
    // A NUL byte marks the file as binary, whatever its extension.
    await writeFile(join(outputDir, 'static', 'image.png'), Buffer.from(`\u0000${fake.github}`))
    await writeFile(join(outputDir, 'static', 'big.js'), `"${fake.github}"`.padEnd(100))
    await writeFile(join(outputDir, 'static', 'app.js'), `"${fake.sanity}"`)

    const findings = await scanBuildOutputForSecrets(outputDir, {
      ignoredValues: new Set([fake.sanity]),
      maxFileSize: 90,
    })

    expect(findings).toEqual(new Map())
  })

  test('scans text files with any extension, or none, matching them as plain text', async () => {
    await writeFile(join(outputDir, 'static', '.env'), `TOKEN=${fake.sanity}\n`)
    await writeFile(join(outputDir, 'static', 'server.pem'), fake.privateKey)
    await writeFile(join(outputDir, 'static', 'NOTES'), `deploy key: ${fake.github}`)

    const findings = await scanBuildOutputForSecrets(outputDir)

    expect(findings).toEqual(
      new Map([
        [join('static', '.env'), ['a Sanity API token']],
        [join('static', 'NOTES'), ['a GitHub token']],
        [join('static', 'server.pem'), ['a private key']],
      ]),
    )
  })

  test('only matches Sanity API tokens inside string literals in code files', async () => {
    await writeFile(join(outputDir, 'static', 'app.css'), `a{b:url(data:x;base64,${fake.sanity})}`)

    expect(await scanBuildOutputForSecrets(outputDir)).toEqual(new Map())
  })

  test('warns about a single file on its own', async () => {
    const {output, warnings} = createMockOutput()
    await writeFile(join(outputDir, 'static', 'a.js'), `"${fake.aws}"`)

    await warnAboutSecretsInBuildOutput(output, outputDir, 'studio')

    expect(warnings()).toEqual([
      `The build output file ${relative(process.cwd(), join(outputDir, 'static', 'a.js'))} contains what looks like an AWS access key. This file is served publicly. Remove it from the source code, and revoke it if the studio has previously been deployed with it.`,
    ])
  })

  test('lists the kinds of secret in a file as "a, b and c"', async () => {
    const {output, warnings} = createMockOutput()
    await writeFile(
      join(outputDir, 'static', 'a.js'),
      `"${fake.sanity}";"${fake.github}";"${fake.npm}"`,
    )

    await warnAboutSecretsInBuildOutput(output, outputDir, 'app')

    expect(warnings()).toEqual([
      `The build output file ${relative(process.cwd(), join(outputDir, 'static', 'a.js'))} contains what looks like a Sanity API token, a GitHub token and an npm token. This file is served publicly. Remove them from the source code, and revoke them if the app has previously been deployed with them.`,
    ])
  })

  test('lists several files in one warning, in path order', async () => {
    const {output, warnings} = createMockOutput()
    await writeFile(join(outputDir, 'static', 'b.js'), `"${fake.sanity}";"${fake.npm}"`)
    await writeFile(join(outputDir, 'static', 'a.js'), `"${fake.aws}"`)

    await warnAboutSecretsInBuildOutput(output, outputDir, 'studio')

    expect(warnings()).toEqual([
      [
        'These files contain what looks like secrets, and are served publicly:',
        `  - ${relative(process.cwd(), join(outputDir, 'static', 'a.js'))}: an AWS access key`,
        `  - ${relative(process.cwd(), join(outputDir, 'static', 'b.js'))}: a Sanity API token and an npm token`,
        'Remove the secrets from the source code, and revoke them if the studio has previously been deployed with them.',
      ].join('\n'),
    ])
  })

  test('leaves out an allowed private key, but still reports a different one', async () => {
    const {output, warnings} = createMockOutput()
    const known = warnAboutSecretEnvironmentVariables(
      output,
      {SANITY_STUDIO_SIGNING_KEY: fake.privateKey},
      'studio',
      {allowedKeys: ['SANITY_STUDIO_SIGNING_KEY']},
    )
    await writeFile(
      join(outputDir, 'static', 'a.js'),
      `const a = ${JSON.stringify(fake.privateKey)}`,
    )
    await writeFile(
      join(outputDir, 'static', 'b.js'),
      `const b = ${JSON.stringify(fake.privateKey2)}`,
    )

    const findings = await scanBuildOutputForSecrets(outputDir, {ignoredValues: known})

    expect(findings).toEqual(new Map([[join('static', 'b.js'), ['a private key']]]))
    expect(warnings()).toEqual([])
  })

  test('leaves out secrets already reported for environment variables', async () => {
    const {output, warnings} = createMockOutput()
    await writeFile(join(outputDir, 'static', 'app.js'), `"${fake.sanity}"`)

    await warnAboutSecretsInBuildOutput(output, outputDir, 'app', {
      ignoredValues: new Set([fake.sanity]),
    })

    expect(warnings()).toEqual([])
  })

  test("throws instead of warning with onDetect: 'fail'", async () => {
    const {output, warnings} = createMockOutput()
    await writeFile(join(outputDir, 'static', 'a.js'), `"${fake.aws}"`)

    const error = await warnAboutSecretsInBuildOutput(output, outputDir, 'studio', {
      onDetect: 'fail',
    }).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(Error)
    expect(stripVTControlCharacters((error as Error).message)).toBe(
      `The build output file ${relative(process.cwd(), join(outputDir, 'static', 'a.js'))} contains what looks like an AWS access key. This file is served publicly. Remove it from the source code, and revoke it if the studio has previously been deployed with it. If these are false matches, set secretScan.onDetect to 'warn' in sanity.cli.ts to build anyway.`,
    )
    expect(warnings()).toEqual([])
  })

  test("does not throw with onDetect: 'fail' when nothing is found", async () => {
    await writeFile(join(outputDir, 'static', 'a.js'), 'const a = 1')

    await expect(
      warnAboutSecretsInBuildOutput(createMockOutput().output, outputDir, 'studio', {
        onDetect: 'fail',
      }),
    ).resolves.toBeUndefined()
  })

  test('does not fail the build when the output cannot be read', async () => {
    const {output, warnings} = createMockOutput()

    await expect(
      warnAboutSecretsInBuildOutput(output, join(outputDir, 'missing'), 'studio'),
    ).resolves.toBeUndefined()
    expect(warnings()).toEqual([])
  })
})
