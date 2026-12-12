import baseConfig from '@repo/oxc-config/oxlint'
import {defineConfig} from 'oxlint'

export default defineConfig({
  ...baseConfig,
  rules: {
    ...baseConfig.rules,
    'import-js/no-extraneous-dependencies': 'off',
    'no-console': 'off',
    // The eval harness runs outside the distributed CLI bundle.
    'no-restricted-imports': 'off',
  },
})
