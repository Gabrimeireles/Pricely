---
name: verify-pricely
description: Prova que uma mudança no Pricely funciona de verdade (web, mobile, backend) e reúne a evidência para o PR. Use antes de declarar pronto, no /merge-gate, ao fechar bug, ou quando pedirem prova, screenshot ou vídeo de uma feature do Pricely.
---

# Verificar o Pricely

Ordem: o mais barato que prova a afirmação. Sempre termine com `scripts/proof.sh` para a evidência do PR.

## 1. Checks do CI (sempre)
| Parte | Comandos (na pasta) |
|---|---|
| backend | `npm run build && npm run lint && npm test` |
| web | `npm run build && npm run lint && npm run knip && npm test` |
| mobile | `flutter analyze && flutter test` (Flutter 3.44.9, ver `ci.yml`; local: `~/sdk/flutter/bin/flutter`) |
| catraca | `node scripts/check-eslint-suppressions.mjs origin/master web/eslint-suppressions.json backend/eslint-suppressions.json` |

## 2. Caminho alterado de verdade
- **Web (sem backend):** os e2e em `web/e2e/` mockam a API com `page.route`. Mudança de tela → um e2e
  cobre o fluxo; `npx playwright test e2e/<spec> --project=chromium`.
- **Mobile:** widget tests em `mobile/test/widget/`; marque cada estado que vale prova com
  `await proofScreenshot(tester, '<nome>', focus: find.text('<título do bloco>'))`.
- **Backend / integração real:** `docker compose up -d postgres redis` (Postgres :5433, Redis :6380),
  em `backend/`: `npm run db:migrate:deploy && npm run db:seed && npm run start:dev` (:3000, `GET /health`).
  Contas do seed local: `customer@pricely.local` / `customer-password`, `admin@pricely.local` / `admin-password`.
  Prova: request e response reais (`curl -i`) do caminho alterado e do caso de erro, colados no PROOF.md.
- **Web contra backend real:** `docker compose up -d` sobe tudo (web em :5173).

## 3. Evidência
```bash
scripts/proof.sh web --grep "<nome do teste>"   # vídeo + screenshot + trace, desktop e Pixel 7, antes e depois
scripts/proof.sh mobile                          # PNGs dos estados marcados com proofScreenshot
```
Abra `.proof/<branch>/PROOF.md`, preencha uma linha por afirmação → artefato, e use a seção "Prova"
como a primeira do corpo do PR (imagens: ver skill `proof` do workspace).

## 4. Armadilhas conhecidas
- Mock do contexto web só via `@/test/pricely-mock` (lint `pricely/shared-context-mock`).
- `useEffect` novo é barrado; o escape é `useMountEffect` para sistema externo no mount.
- No mobile, o FAB "Montar lista" cobre botões perto do rodapé: `ensureVisible` antes do `tap`.
- Mock HTTP instantâneo pula estados intermediários ("Enviando..."): use atraso no mock para prová-los.
