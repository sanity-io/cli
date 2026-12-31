import {constants} from 'node:fs'
import {type FileHandle, lstat, open} from 'node:fs/promises'
import {join} from 'node:path'

async function openRegularTemplateFile(
  path: string,
  flags: number,
  mode?: number,
): Promise<FileHandle> {
  const existing = await lstat(path).catch((error: unknown) => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return
    throw error
  })
  if (existing && (!existing.isFile() || existing.nlink > 1)) {
    throw new Error(`Cannot use a linked or non-regular template file at ${path}`)
  }

  const file = await open(path, flags | (constants.O_NOFOLLOW ?? 0), mode)
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.nlink > 1) {
      throw new Error(`Cannot use a linked or non-regular template file at ${path}`)
    }
    return file
  } catch (error) {
    await file.close()
    throw error
  }
}

async function ignoreGeneratedEnvFile(root: string, filename: string): Promise<void> {
  const file = await openRegularTemplateFile(
    join(root, '.gitignore'),
    constants.O_CREAT | constants.O_RDWR | constants.O_APPEND,
  )
  try {
    const rule = `/${filename}`
    const contents = await file.readFile('utf8')
    if (contents.trimEnd().split('\n').at(-1) !== rule) {
      const eol = contents.includes('\r\n') ? '\r\n' : '\n'
      const separator = contents && !contents.endsWith('\n') ? eol : ''
      await file.appendFile(`${separator}${rule}${eol}`)
    }
  } finally {
    await file.close()
  }
}

export async function writeEnvFileWithToken(
  root: string,
  filename: string,
  contents: string,
): Promise<void> {
  await ignoreGeneratedEnvFile(root, filename)
  const file = await openRegularTemplateFile(
    join(root, filename),
    constants.O_CREAT | constants.O_WRONLY,
    0o600,
  )
  try {
    await file.chmod(0o600)
    await file.truncate()
    await file.writeFile(contents)
  } finally {
    await file.close()
  }
}
