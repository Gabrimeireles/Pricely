// Catraca do lint: falha se algum par arquivo+regra em eslint-suppressions.json ganhou supressões
// em relação à base do PR. Supressão só pode cair (corrija e rode `eslint --prune-suppressions`).
// Uso: node check-eslint-suppressions.mjs <base-ref> <caminho/eslint-suppressions.json>...
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

const [base, ...files] = process.argv.slice(2);
if (!base || files.length === 0) {
  console.error('uso: check-eslint-suppressions.mjs <base-ref> <eslint-suppressions.json>...');
  process.exit(2);
}

const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const counts = (json) =>
  new Map(Object.entries(json).flatMap(([file, rules]) =>
    Object.entries(rules).map(([rule, { count }]) => [`${file} :: ${rule}`, count])));

const grown = [];
for (const file of files) {
  const head = counts(JSON.parse(readFileSync(file, 'utf8')));
  let baseText;
  try {
    const repoPath = relative(repoRoot, file);
    baseText = execFileSync('git', ['show', `${base}:${repoPath}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    console.log(`${file}: não existe em ${base}, catraca começa neste PR.`);
    continue;
  }
  const before = counts(JSON.parse(baseText));
  // Regra que estreia neste PR entra com a dívida inicial; daí em diante só cai.
  const baseRules = new Set([...before.keys()].map((key) => key.split(' :: ')[1]));
  for (const [key, count] of head) {
    if (!baseRules.has(key.split(' :: ')[1])) continue;
    const was = before.get(key) ?? 0;
    if (count > was) grown.push(`${file}: ${key} ${was} → ${count}`);
  }
}

if (grown.length > 0) {
  console.error('Supressões de lint aumentaram (código novo não pode entrar suprimido):');
  for (const line of grown) console.error(`  ${line}`);
  console.error('Corrija a violação seguindo a mensagem da regra em vez de rodar --suppress-all/--suppress-rule.');
  process.exit(1);
}
console.log('Catraca do lint ok: nenhuma supressão nova.');
