import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tsParser from './ts-eslint-parser.mjs';

export default [
  { ignores: ['dist', 'node_modules'] },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2020,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': 'off',
      'no-undef': 'off',
      'no-empty': 'off',
      'react-hooks/rules-of-hooks': 'error',
    },
  },
];
