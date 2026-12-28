# Homolog no servidor ARM64 (Mi 9)

O workflow `deploy-mi9.yml` publica `pricely-backend` e `pricely-web` com a tag `sha-<7hex>-arm64`,
prova o backend dentro do `proot` (`scripts/prova-proot.sh`) e, se ligado, faz o deploy por SSH via Tailscale.
O web sai com `__PRICELY_API_BASE_URL__` no lugar da URL da API; quem publica no aparelho troca o texto.

## Para ligar o deploy

- Variável do repositório: `MI9_DEPLOY=true` (sem ela o job é pulado).
- Secrets do environment `mi9`: `MI9_SSH_HOST`, `MI9_SSH_USER`, `MI9_SSH_PORT`, `MI9_SSH_KEY`
  (chave privada com comando forçado), `MI9_SSH_KNOWN_HOSTS` (linha `[host]:porta tipo chave`, copiada do
  aparelho), `TS_OAUTH_CLIENT_ID` e `TS_OAUTH_SECRET` (cliente OAuth com a tag `tag:ci`).
- No environment `mi9`, limite as branches de deploy à `master` (o environment ainda não existe: criar antes de ligar).
- No aparelho, o comando forçado recebe a linha `deploy pricely <7hex>` (em `SSH_ORIGINAL_COMMAND`):
  é ele que extrai o `<7hex>`, monta a tag `ghcr.io/gabrimeireles/pricely-{backend,web}:sha-<7hex>-arm64`
  e baixa as duas imagens.

A prova roda no `proot` do Ubuntu; o aparelho usa o `proot` do Termux, que é outro binário.
