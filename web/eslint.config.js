import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import agentBans from './eslint.agent-bans.mjs';
import reactHooks from 'eslint-plugin-react-hooks';

// Mock parcial de usePricely quebrou 12 testes quando o contexto cresceu (#485).
const sharedPricelyMock = {
  meta: {
    type: 'problem',
    messages: {
      useShared:
        "Mock do contexto Pricely à mão banido: use vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock')) e resetPricely({...}) no beforeEach. O mock compartilhado é tipado e quebra no build quando o contexto muda.",
    },
  },
  create: (context) => ({
    "CallExpression[callee.object.name='vi'][callee.property.name='mock']"(node) {
      const [target, factory] = node.arguments;
      if (target?.value !== '@/app/pricely-context') return;
      if (factory?.body?.type === 'ImportExpression') return;
      context.report({ node, messageId: 'useShared' });
    },
  }),
};

export default tseslint.config(
  {
    ignores: ['dist/', 'node_modules/'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        ...globals.browser,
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
    ...reactHooks.configs.flat.recommended,
    files: ['src/**/*.{ts,tsx}'],
    rules: { ...reactHooks.configs.flat.recommended.rules, 'react-hooks/exhaustive-deps': 'error' },
  },
  {
    // O escape do banimento de useEffect roda só no mount por definição: deps vazias são o contrato.
    files: ['src/**/use-mount-effect.ts'],
    rules: { 'react-hooks/exhaustive-deps': 'off' },
  },
  {
    // Sem isto, qualquer `// eslint-disable` anula os banimentos: a regra do projeto viraria
    // sugestão. Hoje o código tem zero diretivas inline, então ligar não cria dívida.
    // Precisa de uma diretiva de verdade? Tire a regra do ban, com revisão, em vez de calá-la.
    // SEM `files:` de propósito: com escopo em src/** o bypass seguia aberto em e2e/** e em .js.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
  },
  ...agentBans,
  {
    files: ['src/**/*.spec.{ts,tsx}'],
    plugins: { pricely: { rules: { 'shared-context-mock': sharedPricelyMock } } },
    rules: { 'pricely/shared-context-mock': 'error' },
  },
);
