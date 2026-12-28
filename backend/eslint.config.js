const js = require('@eslint/js');
const globals = require('globals');
const tseslint = require('typescript-eslint');

module.exports = tseslint.config(
  {
    ignores: ['dist/', 'node_modules/'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
      globals: {
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // Sem isto, qualquer `// eslint-disable` anula os banimentos: a regra do projeto viraria
    // sugestão. Hoje o código tem zero diretivas inline, então ligar não cria dívida.
    // Precisa de uma diretiva de verdade? Tire a regra do ban, com revisão, em vez de calá-la.
    // SEM `files:` de propósito: com escopo em src/** o bypass seguia aberto em e2e/** e em .js.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
  },
  // Node 22+ carrega ESM via require.
  ...require('./eslint.agent-bans.mjs').default,
);
