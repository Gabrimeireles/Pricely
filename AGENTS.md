# Pricely: regras de trabalho para agentes

Stack, scripts e estrutura: veja os `package.json`, `pubspec.yaml` e `.github/workflows/ci.yml`.

 - Default execution workflow: each task should complete the cycle `issue -> branch -> implementation -> validation -> commit -> PR` before moving to the next task, unless the plan explicitly groups tasks into a single delivery unit.
 - Branch workflow: publish each task branch and open its PR straight into `master`. A push to `master` builds the images and deploys homolog (`deploy-homolog-server.yml`); the `homolog` branch is obsolete and receives nothing.
 - Issue closing: the PR into `master` carries `Closes #<issue>`.
 - Before `gh pr create` or `gh pr merge`, run `/merge-gate`; the agent hook refuses both without its report for the current commit.
<!-- MANUAL ADDITIONS END -->

## Regra → quem garante

Toda regra abaixo tem uma barreira que a recusa sozinha. Regra sem barreira não entra nesta tabela:
vira issue. A coluna "verificado" é a última vez que alguém conferiu que a barreira realmente dispara.

| Regra | Quem garante | Verificado |
|---|---|---|
| `/merge-gate` antes de `gh pr create` e `gh pr merge` (inclusive por `gh api`/`curl`) | hook `bash-guard`: exige `.git/merge-gate/<branch>.md` com `head:` igual ao commit, campos completos e `Confiança` acima de BAIXA | 2026-12-28 (recusou relatório fora do formato no #579) |
| Parecer do `pipelines:verifier` para o commit do PR antes do merge | hook `handback-check`, que grava `merge-gate/pareceres.md` a partir do relato do agente | 2026-12-28 (#579) |
| Checks do PR verdes antes do merge, mesmo com `--auto` | hook `bash-guard` | 2026-12-28 (#579) |
| `adb push`/`adb install` de APK só com relatório do gate | hook `bash-guard` | não conferido nesta rodada |
| Nada de `eslint-disable` para contornar regra do projeto | `backend/eslint.agent-bans.mjs` e `web/eslint.agent-bans.mjs`, com catraca em `eslint-suppressions.json` nos jobs `Lint ratchet backend`/`Lint ratchet web` | 2026-12-28 |
| Workflow e shell script bem formados | job `workflow-security`: `actionlint` (fixado por checksum) com `-shellcheck`, e `shellcheck` nos `.sh` versionados | 2026-12-28 (#580) |
| Sem `pull_request_target`, `permissions: write-all` ou `contents: write` em workflow | job `workflow-security` | 2026-12-28 |
| Dependência instalada com lockfile (`npm ci`, `flutter pub get`) | job `workflow-security` | 2026-12-28 |
| Migrações versionadas aplicam, e os testes rodam contra Postgres real | jobs `backend` e `web` da CI | 2026-12-28 |
| `JWT_ACCESS_SECRET` padrão não sobe em produção | `backend/src/auth/jwt-secret.ts` lança quando `NODE_ENV=production`, com teste em `backend/test/unit/auth/jwt-secret.spec.ts` | 2026-12-28 |
| Deploy no aparelho só na `master`, com aprovação explícita e nunca em PR de fork | `if` do job `deploy` em `.github/workflows/deploy-mi9.yml`: exige o ref, o evento e `vars.MI9_DEPLOY` | 2026-12-28 (#579) |
