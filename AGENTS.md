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
| Nada de `eslint-disable` para contornar regra do projeto | `linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' }` nos dois `eslint.config.js`, **sem `files:`**, para alcançar tudo que o ESLint analisa | 2026-12-28: o mesmo código com `// eslint-disable-next-line`, com `/* eslint-disable */` e com `/* regra: off */` passava (exit 0) e agora reprova (exit 1), em `src/`, `e2e/` e `.js`, nos dois pacotes. Ressalva: o lint do backend não alcança `test/` (#583), então lá os bans não rodam de jeito nenhum |
| Crescimento de supressões no `eslint-suppressions.json` | `scripts/check-eslint-suppressions.mjs` nos jobs `Lint ratchet backend`/`Lint ratchet web` | 2026-12-28, com ressalva: só reprova regra **já presente** na base, e as duas bases são `{}` hoje, então na prática ainda não protege nada (#582) |
| Workflow e shell script bem formados | job `workflow-security`: `actionlint` (fixado por checksum) com `-shellcheck`, e `shellcheck` nos `.sh` versionados, exceto `.specify/` (vendorizado) | 2026-12-28: workflow com `$VAR` sem aspas e input inexistente → exit 1; `.sh` com `rm -rf $1` → exit 1; limpos → 0 |
| Triggers e permissões perigosas em workflow | job `workflow-security`, em `*.y*ml` e com `-E` tolerante a aspas simples, duplas e espaço extra no valor | 2026-12-28: 8 formas maliciosas reprovam (lista em `on:`, arquivo `.yaml`, `write-all` e `contents: write` cru, com aspas duplas, com aspas simples e com espaço duplo), `contents: read` e `permissions: {}` passam, e o repo real passa. **Ainda escapa, e a barreira não promete cobrir:** chave entre aspas (`"contents": write`), valor na linha seguinte ou em bloco `>-`, âncora YAML (`&p write-all`), tabulação no lugar do espaço (`contents:\twrite`) e espaço antes dos dois-pontos (`contents : write`). Nenhuma dessas formas existe no repo; se aparecer, é para fechar no grep |
| Existe pelo menos um passo de instalação com lockfile (`npm ci`, `flutter pub get`) | job `workflow-security`, ancorado na linha do passo | 2026-12-28: o grep antigo casava com a própria linha do check e passava sem nenhum `npm ci` real; o ancorado reprova esse caso. Ressalva: exige **ao menos um** — trocar 1 dos 3 `npm ci` por `npm install` ainda passa |
| Migrações versionadas aplicam, e os testes rodam contra Postgres real | job `backend` da CI (só ele: o job `web` não tem Postgres nem migração) | **não visto recusando**: exigiria quebrar uma migração de propósito. Só o verde da CI, que é o estado de quem funciona e também de quem não faz nada |
| `JWT_ACCESS_SECRET` padrão não sobe em produção | `backend/src/auth/jwt-secret.ts` lança quando `NODE_ENV=production` | 2026-12-28: o próprio teste afirma a recusa (`expect(() => resolveJwtSecret()).toThrow(...)` em `backend/test/unit/auth/jwt-secret.spec.ts`), e passa na CI |
| Deploy no aparelho só na `master`, com variável de aprovação e nunca em PR de fork | `if` do job `deploy` em `.github/workflows/deploy-mi9.yml` | 2026-12-28: no push da `master` o job foi `skipped` por falta de `vars.MI9_DEPLOY`; o environment `mi9` ainda não existe, então não há aprovação por ambiente |
