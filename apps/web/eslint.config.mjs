import { createRequire } from 'node:module';

const appRequire = createRequire(import.meta.url);
const nextRequire = createRequire(appRequire.resolve('eslint-config-next/package.json'));

const nextPlugin = nextRequire('@next/eslint-plugin-next');
const reactPlugin = nextRequire('eslint-plugin-react');
const reactHooksPlugin = nextRequire('eslint-plugin-react-hooks');
const tsPlugin = nextRequire('@typescript-eslint/eslint-plugin');

const eslintConfig = [
  { ignores: ['.next/**', '.next-dev/**', 'next-env.d.ts', 'public/sw.js', 'scripts/**'] },
  ...tsPlugin.configs['flat/recommended'],
  nextPlugin.flatConfig.recommended,
  nextPlugin.flatConfig.coreWebVitals,
  {
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
    rules: {
      ...reactHooksPlugin.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-require-imports': 'off',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
];

export default eslintConfig;
