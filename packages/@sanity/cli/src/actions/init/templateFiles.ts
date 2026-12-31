import {constants} from 'node:fs'
import {type FileHandle, lstat, open} from 'node:fs/promises'

export async function regularTemplateFileExists(path: string): Promise<boolean> {
  try {
    const stat = await lstat(path)
    if (stat.isFile() && stat.nlink <= 1) return true
    throw new Error(`Cannot use a linked or non-regular template file at ${path}`)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return false
    throw error
  }
}

export async function openRegularTemplateFile(
  path: string,
  flags: number,
  mode?: number,
): Promise<FileHandle> {
  await regularTemplateFileExists(path)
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
