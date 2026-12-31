import {constants} from 'node:fs'
import {join} from 'node:path'

import {openRegularTemplateFile} from './templateFiles.js'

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
