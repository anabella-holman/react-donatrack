import js from '@eslint/js'
import globals from 'globals'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['src/sin-react/**/*.js', 'vite.config.ts'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.browser },
  },
])
