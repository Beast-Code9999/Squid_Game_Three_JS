// ESLint config for the whole repo. Run with: npm run lint
import js from '@eslint/js'
import globals from 'globals'

export default [
    {
        ignores: ['**/node_modules/**', '**/dist/**']
    },
    js.configs.recommended,
    {
        rules: {
            // Unused function arguments are fine (e.g. update(deltaTime, now) overrides)
            'no-unused-vars': ['error', { args: 'none' }]
        }
    },
    {
        files: ['client/**/*.js'],
        languageOptions: { globals: globals.browser }
    },
    {
        files: ['server/**/*.js', 'client/vite.config.js', 'eslint.config.js'],
        languageOptions: { globals: globals.node }
    },
    {
        files: ['shared/**/*.js'],
        // Shared code runs in both, so it may only use what both provide
        languageOptions: { globals: { ...globals['shared-node-browser'] } }
    }
]
