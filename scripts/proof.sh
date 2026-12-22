#!/usr/bin/env bash
# Prova de funcionamento: gera .proof/<branch>/{depois,antes}/{web,mobile}/ + PROOF.md.
# Uso: scripts/proof.sh [web|mobile|all] [--grep "padrão do teste"] [--base origin/master] [--no-before]
#   web    → Playwright em modo prova (vídeo, screenshot, trace; desktop e Pixel 7)
#   mobile → widget tests com proofScreenshot(...) em tamanho de celular, fontes reais
# "antes" roda o mesmo cenário num worktree da base: nunca invente o antes.
set -euo pipefail
target="${1:-all}"; shift || true
grep_args=(); base="origin/master"; before=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --grep) grep_args=(--grep "$2"); shift 2 ;;
    --base) base="$2"; shift 2 ;;
    --no-before) before=0; shift ;;
    *) echo "argumento desconhecido: $1" >&2; exit 2 ;;
  esac
done

repo="$(git rev-parse --show-toplevel)"
branch="$(git rev-parse --abbrev-ref HEAD)"
out="$repo/.proof/${branch//\//-}"
flutter_bin="${FLUTTER:-flutter}"

run_web() { # $1 = raiz do checkout, $2 = pasta de saída
  (cd "$1/web" && PROOF_DIR="$2/web" npx playwright test "${grep_args[@]}" --reporter=line) || echo "AVISO: testes web falharam em $1 (artefatos guardados mesmo assim)"
}
run_mobile() {
  local tests=""
  if [[ -d "$1/mobile/test" ]]; then tests="$(cd "$1/mobile" && grep -rl "proofScreenshot(" test --include='*_test.dart')" || true; fi
  [[ -n "$tests" ]] || { echo "mobile: nenhum teste marca proofScreenshot em $1"; return 0; }
  # shellcheck disable=SC2086 # lista de arquivos separada por espaço de propósito
  (cd "$1/mobile" && PROOF_DIR="$2/mobile" "$flutter_bin" test $tests) || echo "AVISO: testes mobile falharam em $1"
}
run_all() { [[ "$target" == web || "$target" == all ]] && run_web "$1" "$2"; [[ "$target" == mobile || "$target" == all ]] && run_mobile "$1" "$2"; true; }

rm -rf "$out"; mkdir -p "$out"
echo "== depois ($branch @ $(git rev-parse --short HEAD))"; run_all "$repo" "$out/depois"

if [[ $before == 1 ]]; then
  wt="$(mktemp -d)/base"
  git fetch -q origin "${base#origin/}" 2>/dev/null || true
  git worktree add -q --detach "$wt" "$base"
  trap 'git -C "$repo" worktree remove --force "$wt"' EXIT
  echo "== antes ($base @ $(git rev-parse --short "$base"))"
  [[ "$target" == mobile ]] || (cd "$wt/web" && npm ci --silent)
  # Os helpers de prova podem não existir na base: copia os do branch para o antes ser comparável.
  cp "$repo/web/playwright.config.ts" "$wt/web/playwright.config.ts"
  mkdir -p "$wt/mobile/test/support"
  cp "$repo/mobile/test/flutter_test_config.dart" "$wt/mobile/test/"
  cp "$repo/mobile/test/support/proof_screenshot.dart" "$wt/mobile/test/support/"
  run_all "$wt" "$out/antes"
fi

{
  echo "# Prova — $branch"
  echo
  echo "Gerada em $(date -Is) · depois: \`$(git rev-parse --short HEAD)\` · antes: \`${base}\` $( [[ $before == 1 ]] && git rev-parse --short "$base" || echo '(não gerado)')"
  echo
  echo "| Afirmação | Artefato | Como reproduzir |"
  echo "|---|---|---|"
  echo "| _preencha: o que esta mudança prova_ | | \`scripts/proof.sh $target ${grep_args[*]:-}\` |"
  echo
  echo "## Artefatos"
  (cd "$out" && find . -type f \( -name '*.png' -o -name '*.webm' -o -name 'trace.zip' \) | sort | sed 's#^\./#- #')
} > "$out/PROOF.md"
echo "Prova em $out (abra PROOF.md; trace: npx playwright show-trace <trace.zip>)"
