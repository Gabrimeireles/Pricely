# Pricely: regras de trabalho para agentes

Stack, scripts e estrutura: veja os `package.json`, `pubspec.yaml` e `.github/workflows/ci.yml`.

 - Default execution workflow: each task should complete the cycle `issue -> branch -> implementation -> validation -> commit -> PR` before moving to the next task, unless the plan explicitly groups tasks into a single delivery unit.
 - Branch workflow: publish each task branch and open its PR straight into `master`. A push to `master` builds the images and deploys homolog (`deploy-homolog-server.yml`); the `homolog` branch is obsolete and receives nothing.
 - Issue closing: the PR into `master` carries `Closes #<issue>`.
 - Before `gh pr create` or `gh pr merge`, run `/merge-gate`; the agent hook refuses both without its report for the current commit.
<!-- MANUAL ADDITIONS END -->

## Regra → quem garante

Toda regra abaixo tem uma barreira que a recusa sozinha. Regra sem barreira não entra nesta tabela:
vira issue. "Verificado" só vale quando alguém viu a barreira **recusar** o caso que ela promete
recusar — ver o arquivo existir não conta.

| Regra | Quem garante | Visto recusando |
|---|---|---|
| `/merge-gate` antes de `gh pr create` e `gh pr merge` (inclusive por `gh api`/`curl`) | hook `bash-guard`: exige `.git/merge-gate/<branch>.md` com `head:` igual ao commit, campos completos e `Confiança` acima de BAIXA | 2026-12-28: recusou relatório fora do formato no #579, e `gate-check --merge 581` recusou por falta de parecer |
| Parecer do `pipelines:verifier` para o commit do PR antes do merge | hook `handback-check`, que grava `merge-gate/pareceres.md` a partir do relato do agente | 2026-12-28 (#579, #581) |
| Checks do PR verdes antes do merge, mesmo com `--auto` | hook `bash-guard` | 2026-12-28, só pelo teste do próprio hook (`bash-guard.test.sh`); ainda não com um PR vermelho de verdade |
| `adb push`/`adb install` de APK só com relatório do gate | hook `bash-guard` | 2026-12-28, pelo teste do hook |
| Nada de `eslint-disable` para contornar regra do projeto | `linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' }` nos dois `eslint.config.js` | 2026-12-28: `x!` reprova; o mesmo código com `// eslint-disable-next-line no-restricted-syntax` **passava** (exit 0) e agora reprova (exit 1), em `backend` e `web` |
| Crescimento de supressões no `eslint-suppressions.json` | `scripts/check-eslint-suppressions.mjs` nos jobs `Lint ratchet backend`/`Lint ratchet web` | 2026-12-28, com ressalva: só reprova regra **já presente** na base, e as duas bases são `{}` hoje, então na prática ainda não protege nada (#582) |
| Workflow e shell script bem formados | job `workflow-security`: `actionlint` (fixado por checksum) com `-shellcheck`, e `shellcheck` nos `.sh` versionados, exceto `.specify/` (vendorizado) | 2026-12-28: workflow com `$VAR` sem aspas e input inexistente → exit 1; `.sh` com `rm -rf $1` → exit 1; limpos → 0 |
| Sem `pull_request_target`, `permissions: write-all` ou `contents: write` em workflow | job `workflow-security` | 2026-12-28: a forma de lista em `on:` escapava do grep antigo e agora reprova |
| Dependência instalada com lockfile (`npm ci`, `flutter pub get`) | job `workflow-security`, ancorado na linha do passo | 2026-12-28: o grep antigo casava com a própria linha do check e passava sem nenhum `npm ci` real; o ancorado reprova esse caso |
| Migrações versionadas aplicam, e os testes rodam contra Postgres real | job `backend` da CI (só ele: o job `web` não tem Postgres nem migração) | 2026-12-28, pelo verde da CI |
| `JWT_ACCESS_SECRET` padrão não sobe em produção | `backend/src/auth/jwt-secret.ts` lança quando `NODE_ENV=production`, com teste em `backend/test/unit/auth/jwt-secret.spec.ts` | 2026-12-28: `PASS test/unit/auth/jwt-secret.spec.ts` na CI |
| Deploy no aparelho só na `master`, com variável de aprovação e nunca em PR de fork | `if` do job `deploy` em `.github/workflows/deploy-mi9.yml` | 2026-12-28: no push da `master` o job foi `skipped` por falta de `vars.MI9_DEPLOY`; o environment `mi9` ainda não existe, então não há aprovação por ambiente |
