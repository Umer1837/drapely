import js from '@eslint/js';
import globals from 'globals';

/** NFR-15: the server must pass ESLint with zero errors (`npm run lint`). */
export default [
  { ignores: ['node_modules/', 'uploads/', '.data/', 'public/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
];
