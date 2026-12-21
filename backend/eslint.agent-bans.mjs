// Banimentos do que agentes de IA usam errado. A mensagem de cada regra já diz a correção:
// o agente lê o erro do lint e conserta sozinho (o hook lint-on-edit devolve o erro na hora).
//
// Uso no eslint.config.(js|mjs) do projeto (flat config):
//   import agentBans from './eslint.agent-bans.mjs';
//   export default [...configExistente, ...agentBans];
// Ajuste FILES/ESCAPE_HATCHES ao projeto. Só regras do core do ESLint: nenhuma dependência nova.
// Regras de tipo (no-explicit-any, ban-ts-comment, no-floating-promises) estão no fim, comentadas,
// para projetos que já usam typescript-eslint.

const FILES = ['src/**/*.{ts,tsx,js,jsx}'];
const TEST_FILES = ['**/*.{spec,test}.{ts,tsx,js,jsx}', '**/e2e/**'];
// Únicos arquivos onde useEffect pode aparecer (o hook de escape documentado).
const ESCAPE_HATCHES = ['src/**/use-mount-effect.{ts,tsx}', 'src/**/useMountEffect.{ts,tsx}'];

const useEffectMsg =
  'useEffect banido: agentes criam sincronização escondida por arrays de dependência. ' +
  'Use, nesta ordem: valor derivado no render (const x = f(props)); handler do evento que causa a mudança; ' +
  'useQuery/useSWR/loader do router para buscar dados; key={id} para resetar estado; ' +
  'useMountEffect (src/**/use-mount-effect.ts) só para integrar com sistema externo no mount.';

export default [
  {
    files: FILES,
    ignores: [...TEST_FILES, ...ESCAPE_HATCHES],
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-restricted-syntax': ['error',
        // Por chamada, não por import: a catraca conta ocorrências, e restringir o import acusaria `import * as React`.
        { selector: "CallExpression[callee.name='useEffect']", message: useEffectMsg },
        { selector: "CallExpression[callee.object.name='React'][callee.property.name='useEffect']", message: useEffectMsg },
        { selector: 'TSAsExpression > TSAnyKeyword', message: '`as any` banido: tipe o valor de verdade, use `unknown` e valide (zod/valibot) na fronteira, ou corrija o tipo de origem.' },
        { selector: 'TSNonNullExpression', message: 'Asserção `!` banida: trate o caso nulo (early return, ?? valor padrão) ou garanta o tipo na origem.' },
        { selector: "CallExpression[callee.property.name='catch'] > ArrowFunctionExpression[body.type='BlockStatement'][body.body.length=0]", message: '.catch(() => {}) vazio banido: o erro some sem rastro. Mostre ao usuário (toast/estado de erro), registre com contexto, ou deixe propagar.' },
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'dangerouslySetInnerHTML banido: renderize como texto/JSX; se for HTML confiável de verdade, passe por um sanitizador (DOMPurify) num componente único e revisado.' },
        { selector: "CallExpression[callee.name='setTimeout'][arguments.length=2] > ArrowFunctionExpression[body.type='BlockStatement'][body.body.length=0]", message: 'setTimeout vazio banido (espera às cegas): aguarde o evento/promise real.' },
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-empty': ['error', { allowEmptyCatch: false }],
    },
  },
  {
    files: TEST_FILES,
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "CallExpression[callee.object.name=/^(it|test|describe)$/][callee.property.name='only']", message: '.only banido: roda só um teste e o CI passa sem testar o resto. Remova o .only.' },
        // Só o .skip que desliga um teste (2º argumento é a função); test.skip(condição, 'motivo') continua liberado.
        { selector: "CallExpression[callee.object.name=/^(it|test|describe)$/][callee.property.name='skip'][arguments.1.type=/FunctionExpression$/]", message: '.skip de teste banido: conserte o teste, apague se o comportamento não existe mais, ou use skip condicional com motivo (test.skip(cond, \'motivo\')).' },
        { selector: "CallExpression[callee.name='setTimeout']", message: 'setTimeout em teste banido: use waitFor/findBy*, fake timers (vi.useFakeTimers) ou aguarde a promise.' },
      ],
    },
  },
  // Com typescript-eslint (descomente se o projeto já usa):
  // {
  //   files: FILES,
  //   rules: {
  //     '@typescript-eslint/no-explicit-any': 'error',
  //     '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': 'allow-with-description', 'ts-ignore': true }],
  //     '@typescript-eslint/no-floating-promises': 'error',   // precisa de parserOptions.project
  //   },
  // },
];
