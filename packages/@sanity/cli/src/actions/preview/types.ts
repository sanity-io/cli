import {type PreviewCommand} from '../../commands/preview.js'

export type PreviewFlags = {
  [Flag in keyof PreviewCommand['flags'] as Exclude<Flag, 'studio'>]: PreviewCommand['flags'][Flag]
}
