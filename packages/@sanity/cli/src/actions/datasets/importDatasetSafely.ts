import {createReadStream, createWriteStream} from 'node:fs'
import {lstat, mkdir, mkdtemp, realpath, rename, rm, stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {StringDecoder} from 'node:string_decoder'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createUnzip} from 'node:zlib'

import {sanityImport} from '@sanity/import'
import {x as extractTar} from 'tar'
import {glob} from 'tinyglobby'

import {isTar} from '../../util/isTar.js'
import {createPublicAssetFetch} from './publicAssetFetch.js'

interface AssetPolicy {
  allowOutsideLocalDirectory?: boolean
  allowPrivateAssetUrls?: boolean
  localDirectory?: string
}

interface LocalAssets {
  allowFailingAssets: boolean
  canonicalDirectory: string | undefined
  directory: string
}

const ASSET_URL = /^(?:file|image)@([a-z]+:\/\/[\s\S]*)$/i
const RELATIVE_FILE_URL = /^file:\/\/\.\//i
const RELATIVE_ASSET_URL = /(?:file|https?):\/\/\.\//i
// eslint-disable-next-line no-control-regex -- Check characters URL parsers might discard.
const ASSET_URL_CONTROL = /[\u0000-\u001F\u007F\u2028\u2029]/

type ImportOptions = Parameters<typeof sanityImport>[1]
type ImportResult = Awaited<ReturnType<typeof sanityImport>>

export async function importDatasetSafely(
  source: Readable,
  options: ImportOptions,
  policy: AssetPolicy,
): Promise<ImportResult> {
  const http = policy.allowPrivateAssetUrls ? undefined : createPublicAssetFetch()
  const importOptions = {...options, ...(http ? {assetFetch: http.fetch} : {})}

  try {
    const {header, stream} = await openImportSource(source)
    const directory = policy.localDirectory ? path.resolve(policy.localDirectory) : undefined
    const allowOutside = Boolean(directory && policy.allowOutsideLocalDirectory)
    if (isTar(header)) return await importArchive(stream, importOptions, allowOutside)

    const checked = Readable.from(validateNdjson(stream, importOptions, directory, allowOutside))
    try {
      return await sanityImport(checked, {
        ...importOptions,
        ...(directory ? {assetsBase: directory} : {}),
      })
    } finally {
      checked.destroy()
      stream.destroy()
    }
  } finally {
    source.destroy()
    await http?.close()
  }
}

async function openImportSource(source: Readable): Promise<{header: Buffer; stream: Readable}> {
  let current = source
  for (let layer = 0; layer <= 3; layer++) {
    const input = current
    const iterator = input.iterator()
    const chunks: Buffer[] = []
    let size = 0
    while (size < 262) {
      const next: IteratorResult<unknown> = await iterator.next()
      if (next.done) break
      const chunk = toBuffer(next.value)
      chunks.push(chunk)
      size += chunk.length
    }
    const header = Buffer.concat(chunks, Math.min(size, 262))
    const stream = Readable.from(
      (async function* () {
        try {
          yield* chunks
          for await (const chunk of {[Symbol.asyncIterator]: () => iterator}) yield toBuffer(chunk)
        } finally {
          input.destroy()
        }
      })(),
    )
    if (isTar(header) || !isCompressed(header)) return {header, stream}
    if (layer === 3) {
      stream.destroy()
      throw new Error('Maximum recursion reached')
    }
    current = stream.compose(createUnzip())
  }
  throw new Error('Unable to open import source')
}

function toBuffer(chunk: unknown): Buffer {
  if (Buffer.isBuffer(chunk)) return chunk
  if (typeof chunk === 'string') return Buffer.from(chunk)
  if (chunk instanceof Uint8Array) return Buffer.from(chunk)
  throw new TypeError('Expected the import stream to contain text or bytes')
}

function isCompressed(header: Buffer): boolean {
  const gzip = header[0] === 0x1f && header[1] === 0x8b && header[2] === 0x08
  const deflate = header[0] === 0x78 && [0x01, 0x5e, 0x9c, 0xda].includes(header[1] ?? 0)
  return gzip || deflate
}

async function importArchive(
  stream: Readable,
  options: ImportOptions,
  allowOutside: boolean,
): Promise<ImportResult> {
  const temporary = await mkdtemp(path.join(tmpdir(), 'sanity-dataset-import-'))
  const directory = path.join(temporary, 'archive')
  try {
    await mkdir(directory)
    await extractTar({
      cwd: directory,
      filter: (_name, entry) =>
        entry.type === 'Directory' || entry.type === 'File' || entry.type === 'OldFile',
      input: stream,
      strict: true,
    })

    const candidates = await glob(['*.ndjson', '*/*.ndjson', '*/*/*.ndjson'], {
      absolute: true,
      cwd: directory,
      followSymbolicLinks: false,
    })
    // Export archives keep data above their bundled asset directories, whose files may also be NDJSON.
    const depth = (file: string) => path.relative(directory, file).split(path.sep).length
    const [file] = candidates.toSorted((left, right) => depth(left) - depth(right))
    if (!file) throw new Error('ndjson-file not found in tarball')
    if (candidates.some((candidate) => candidate !== file && depth(candidate) === depth(file))) {
      throw new Error('Import archives must contain one NDJSON document file.')
    }

    const documentDirectory = path.dirname(file)
    const readDocuments = (onBlankCrlf?: () => void) =>
      validateNdjson(createReadStream(file), options, documentDirectory, allowOutside, onBlankCrlf)
    let hasBlankCrlf = false
    for await (const _chunk of readDocuments(() => (hasBlankCrlf = true))) {
      // Finish validation before the importer opens the staged archive.
    }
    if (hasBlankCrlf) {
      const normalized = path.join(temporary, 'normalized.ndjson')
      await pipeline(readDocuments(), createWriteStream(normalized))
      await rename(normalized, file)
    }
    return await sanityImport(documentDirectory, options)
  } finally {
    stream.destroy()
    await rm(temporary, {force: true, recursive: true})
  }
}

async function* validateNdjson(
  source: Readable,
  {allowFailingAssets = false, allowReplacementCharacters = false}: ImportOptions,
  directory?: string,
  allowOutsideLocalDirectory = false,
  onBlankCrlf?: () => void,
): AsyncGenerator<Buffer> {
  const canonicalDirectory =
    directory && !allowOutsideLocalDirectory ? await realpath(directory) : undefined
  const localAssets = directory ? {allowFailingAssets, canonicalDirectory, directory} : undefined
  const decoder = new StringDecoder('utf8')
  let pending = ''
  let lineNumber = 0
  for await (const chunk of source) {
    const lines = (pending + decoder.write(chunk)).split('\n')
    pending = lines.pop() ?? ''
    for (const [index, line] of lines.entries()) {
      lineNumber++
      // The importer splits on LF and accepts empty lines. Keep the line number for later errors.
      if (line === '\r') {
        lines[index] = ''
        onBlankCrlf?.()
        continue
      }
      await validateLine(line, lineNumber, allowReplacementCharacters, localAssets)
    }
    if (lines.length > 0) yield Buffer.from(`${lines.join('\n')}\n`)
  }
  const lastLine = pending + decoder.end()
  await validateLine(lastLine, lineNumber + 1, allowReplacementCharacters, localAssets)
  if (lastLine) yield Buffer.from(lastLine)
}

async function validateLine(
  line: string,
  lineNumber: number,
  allowReplacementCharacters: boolean,
  localAssets?: LocalAssets,
): Promise<void> {
  if (!line) return
  if (!allowReplacementCharacters && line.includes('\uFFFD')) {
    const error = new Error(`Unicode replacement character (U+FFFD) found on line ${lineNumber}.`)
    error.name = 'ReplacementCharError'
    throw error
  }

  let document: unknown
  try {
    document = JSON.parse(line)
  } catch (error) {
    throw new Error(`Failed to parse line #${lineNumber}: expected a JSON document`, {cause: error})
  }

  const nodes = [{field: '', value: document}]
  while (nodes.length > 0) {
    const {field, value: node} = nodes.pop()!
    if (node === null || typeof node !== 'object') continue
    for (const [key, value] of Object.entries(node)) {
      const property = fieldPath(field, key, Array.isArray(node))
      const assetUrl =
        key === '_sanityAsset' && typeof value === 'string' && ASSET_URL.exec(value)?.[1]
      if (assetUrl) {
        const problem = await findAssetProblem(assetUrl, localAssets)
        if (problem) throw new Error(`Document on line ${lineNumber}, ${property}. ${problem}`)
      } else if (value !== null && typeof value === 'object') {
        nodes.push({field: property, value})
      }
    }
  }
}

function fieldPath(parent: string, key: string, array: boolean): string {
  if (array) return `${parent}[${key}]`
  if (/^[a-z_]\w*$/i.test(key)) return parent ? `${parent}.${key}` : key
  return `${parent}[${JSON.stringify(key)}]`
}

async function findAssetProblem(
  asset: string,
  localAssets?: LocalAssets,
): Promise<string | undefined> {
  if (ASSET_URL_CONTROL.test(asset))
    return 'Asset URLs cannot contain control characters or line breaks.'
  if (RELATIVE_ASSET_URL.test(asset.replace(RELATIVE_FILE_URL, ''))) {
    return 'Only local file URLs can use relative asset paths.'
  }

  if (!/^file:/i.test(asset)) {
    const url = URL.parse(asset)
    if (url?.username || url?.password) return 'Asset URLs cannot include login credentials.'
    return undefined
  }
  if (!localAssets) {
    return 'Local asset files must be bundled in an archive when importing from a URL or stdin.'
  }

  const {allowFailingAssets, canonicalDirectory, directory} = localAssets
  if (!canonicalDirectory) return undefined

  const directoryUrl = pathToFileURL(directory)
  const url = URL.parse(asset.replace(RELATIVE_FILE_URL, `${directoryUrl.href}/`))
  if (!url) return 'Local asset URL is invalid.'
  const outsideDirectory = 'Local asset files must stay inside the import directory.'
  if (url.hostname !== directoryUrl.hostname) return outsideDirectory

  let filename: string
  try {
    filename = fileURLToPath(url)
  } catch {
    return 'Local asset URL is invalid.'
  }
  if (!isInsideDirectory(directory, filename) && !isInsideDirectory(canonicalDirectory, filename)) {
    return outsideDirectory
  }

  try {
    const canonicalFilename = await realpath(filename)
    if (!isInsideDirectory(canonicalDirectory, canonicalFilename)) return outsideDirectory
    if (!(await stat(canonicalFilename)).isFile()) return 'Local assets must be regular files.'
  } catch (error) {
    if (
      allowFailingAssets &&
      isMissing(error) &&
      (await missingAssetIsConfined(filename, canonicalDirectory))
    ) {
      return undefined
    }
    return 'Local asset file could not be resolved.'
  }
  return undefined
}

async function missingAssetIsConfined(filename: string, directory: string): Promise<boolean> {
  try {
    let candidate = filename
    while (candidate !== path.dirname(candidate)) {
      const entry = await lstat(candidate).catch((error: unknown) => {
        if (isMissing(error)) return
        throw error
      })
      if (entry) {
        // A missing target can have an unresolved link at its original path.
        if (candidate === filename) return false
        const parent = await realpath(candidate)
        return (
          (parent === directory || isInsideDirectory(directory, parent)) &&
          (await stat(parent)).isDirectory()
        )
      }
      candidate = path.dirname(candidate)
    }
  } catch {
    return false
  }
  return false
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

function isInsideDirectory(directory: string, filename: string): boolean {
  const relative = path.relative(directory, filename)
  return (
    !!relative &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  )
}
