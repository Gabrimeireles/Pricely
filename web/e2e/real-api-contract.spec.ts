import { expect, test } from '@playwright/test';

// Estes testes NAO chamam mockApi: batem no backend de verdade, com o seed aplicado.
// Existem para pegar o que a suite mockada nao ve (#592): o mock e tipado contra
// web/src/app/api.ts, que e uma copia independente dos tipos de
// backend/src/common/contracts/. Renomear um campo so no backend deixa os dois
// typechecks verdes e o mock coerente, e so quebra aqui -- mas so se for um dos
// campos que este spec afirma; os demais somem sem ninguem notar.
//
// Rodam so no projeto `real-api` (playwright.config.ts). A URL da API vem de
// VITE_API_BASE_URL, com fallback para localhost:3000 -- a variavel nao e
// obrigatoria, mas o backend no ar e: sem ele, o primeiro request falha.
// O baseURL do projeto e o web (5174); a API fica noutra porta.
const apiBaseUrl = process.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

test.describe('contrato com a API real @real-api', () => {
  test('a pagina de ofertas monta a partir do JSON do backend', async ({
    page,
  }) => {
    // Primeiro a API: separa "backend fora do ar" de "web nao renderiza".
    const regions = await page.request.get(`${apiBaseUrl}/regions`);
    expect(regions.ok(), 'GET /regions deveria responder 2xx').toBeTruthy();
    const body = await regions.json();
    expect(
      Array.isArray(body),
      '/regions deveria devolver uma lista',
    ).toBeTruthy();
    expect(
      body.length,
      'o seed deveria ter ao menos uma regiao',
    ).toBeGreaterThan(0);

    // Quatro campos de regiao, nao todos: `pricely-context.tsx` tambem le `id`,
    // `stateCode`, `implantationStatus` e `establishments`, que este spec nao afirma.
    // Um rename em qualquer um dos quatro abaixo derruba esta linha.
    expect(body[0]).toMatchObject({
      slug: expect.any(String),
      name: expect.any(String),
      activeEstablishmentCount: expect.any(Number),
      offerCoverageStatus: expect.stringMatching(/^(live|collecting_data)$/),
    });

    const offers = await page.request.get(
      `${apiBaseUrl}/regions/${body[0].slug}/offers`,
    );
    expect(
      offers.ok(),
      'GET /regions/:slug/offers deveria responder 2xx',
    ).toBeTruthy();
    const offersBody = await offers.json();
    expect(
      offersBody.offers?.length,
      'o seed deveria ter ao menos uma oferta',
    ).toBeGreaterThan(0);
    // Os campos que `toOffers` em web/src/app/queries.ts le de cada oferta, separados
    // como o contrato do backend os declara (backend/src/common/contracts/regions.contract.ts):
    // oito sao obrigatorios e dois sao opcionais. Os dois opcionais ficam de fora porque o
    // contrato os marca opcionais, e a pagina trata a ausencia dos dois. No caso do
    // `imageUrl` isso ja seria obrigatorio hoje: sai como `?? undefined`, o JSON omite a
    // chave, e bastaria a primeira oferta do seed nao ter imagem para reprovar sem quebra
    // nenhuma. O `savingsVsComparison` o servico sempre manda; esta fora pela regra, nao
    // porque falharia hoje.
    const obrigatorios = {
      id: expect.any(String),
      displayName: expect.any(String),
      packageLabel: expect.any(String),
      storeName: expect.any(String),
      neighborhood: expect.any(String),
      category: expect.any(String),
      priceAmount: expect.any(Number),
      confidenceLevel: expect.stringMatching(/^(high|medium|low)$/),
    };
    const primeiraOferta = offersBody.offers[0];
    const ausentes = Object.keys(obrigatorios).filter(
      (campo) => !(campo in primeiraOferta),
    );
    expect(
      ausentes,
      'campos obrigatorios que a pagina le e a API nao devolve',
    ).toEqual([]);
    // Presenca e tipo: um campo que mudou de tipo passa pela checagem de chave acima.
    expect(primeiraOferta).toMatchObject(obrigatorios);

    // Agora a pagina: o nome do produto so aparece se o web souber ler esse JSON.
    await page.goto('/ofertas');
    await expect(
      page.getByRole('heading', { name: 'Ofertas', level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText(offersBody.offers[0].displayName).first(),
    ).toBeVisible({
      timeout: 15_000,
    });
  });
});
