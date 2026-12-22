# Pricely: regras de trabalho para agentes

Stack, scripts e estrutura: veja os `package.json`, `pubspec.yaml` e `.github/workflows/ci.yml`.

 - Default execution workflow: each task should complete the cycle `issue -> branch -> implementation -> validation -> commit -> PR` before moving to the next task, unless the plan explicitly groups tasks into a single delivery unit.
 - Branch workflow: publish each task branch and open its PR straight into `master`. A push to `master` builds the images and deploys homolog (`deploy-homolog-server.yml`); the `homolog` branch is obsolete and receives nothing.
 - Issue closing: the PR into `master` carries `Closes #<issue>`.
 - Before `gh pr create` or `gh pr merge`, run `/merge-gate`; the agent hook refuses both without its report for the current commit.
<!-- MANUAL ADDITIONS END -->
