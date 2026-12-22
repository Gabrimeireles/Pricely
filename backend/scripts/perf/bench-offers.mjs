// Mede /regions/:slug/offers por cenário: mediana, p95, tamanho e hash do corpo (#518, #529).
//   node scripts/perf/bench-offers.mjs http://127.0.0.1:3030 [http://127.0.0.1:3031]
// Com duas URLs, compara as versões no mesmo banco e falha se algum hash diferir.
// Cada cenário precisa devolver ofertas e, exceto o padrão, um corpo diferente do padrão:
// um parâmetro com nome errado (?query em vez de ?q) cai na listagem padrão e parece rápido.
import { createHash } from 'node:crypto';

const runs = Number(process.env.BENCH_RUNS ?? 15);
const path = '/regions/sao-paulo-sp/offers';
const cases = [
  '',
  '?sort=lowest-price',
  '?sort=highest-savings',
  '?sort=most-recent&page=40',
  '?category=Categoria%203',
  '?q=Produto%20Vol%2042',
  '?q=vol',
  '?store=Loja%20Vol%207&sort=highest-confidence',
];

async function bench(base) {
  const results = {};
  for (const query of cases) {
    const times = [];
    let body = '';
    for (let index = 0; index <= runs; index += 1) {
      const startedAt = performance.now();
      const response = await fetch(base + path + query);
      body = await response.text();
      if (!response.ok)
        throw new Error(`${query || '(padrão)'}: HTTP ${response.status}`);
      if (index > 0) times.push(performance.now() - startedAt); // a 1ª aquece
    }
    times.sort((left, right) => left - right);
    const parsed = JSON.parse(body);
    if (!parsed.offers?.length)
      throw new Error(
        `${query || '(padrão)'}: nenhuma oferta; o volume foi carregado?`,
      );
    results[query || '(padrão)'] = {
      median: Math.round(times[Math.floor(times.length / 2)]),
      p95: Math.round(times[Math.ceil(times.length * 0.95) - 1]),
      kbUncompressed: Number((Buffer.byteLength(body) / 1024).toFixed(1)),
      hash: createHash('sha1').update(body).digest('hex').slice(0, 10),
    };
  }
  const defaultHash = results['(padrão)'].hash;
  for (const [label, result] of Object.entries(results)) {
    if (label !== '(padrão)' && result.hash === defaultHash) {
      throw new Error(
        `${label}: corpo igual ao padrão; o parâmetro foi ignorado?`,
      );
    }
  }
  return results;
}

const [first, second] = process.argv.slice(2);
if (!first) {
  console.error(
    'uso: node scripts/perf/bench-offers.mjs <url-base> [url-base-para-comparar]',
  );
  process.exit(64);
}
const a = await bench(first);
console.log(first);
console.table(a);
if (second) {
  const b = await bench(second);
  console.log(second);
  console.table(b);
  const different = Object.keys(a).filter(
    (label) => a[label].hash !== b[label].hash,
  );
  if (different.length) {
    console.error(
      `respostas diferentes entre as versões: ${different.join(', ')}`,
    );
    process.exit(1);
  }
  console.log('respostas idênticas nos', Object.keys(a).length, 'cenários');
}
