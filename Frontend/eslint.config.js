import js from '@eslint/js'
import globals from 'globals'
import { defineConfig } from 'eslint/config'

// Minimal ESLint 9 setup: core recommended rules for browser JSX, Node globals for tooling files.
export default defineConfig([
  { ignores: ['dist/**'] },
  {
    files: ['**/*.{js,jsx}'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Core ESLint does not see JSX usage, so component names (Capitalized, or framer-motion's
      // `motion` used as <motion.div>) are exempt instead of adding a React lint plugin.
      'no-unused-vars': ['error', { varsIgnorePattern: '^([A-Z_]|motion$)', argsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    files: ['vite.config.js', 'eslint.config.js', 'tests/**/*.js'],
    languageOptions: { globals: globals.node },
  },
])
