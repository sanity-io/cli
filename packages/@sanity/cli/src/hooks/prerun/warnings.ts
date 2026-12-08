import {type Hook} from '@oclif/core'

import {warnOnNonProductionEnvironment} from '../../util/warnOnNonProductionEnvironment.js'

/** @internal */
export const warnings: Hook.Prerun = async function () {
  warnOnNonProductionEnvironment()
}
