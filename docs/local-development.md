# Desenvolvimento local

## Visao geral

O projeto esta dividido em tres superficies principais:

- `backend/` para a API NestJS
- `mobile/` para o aplicativo Flutter
- `web/` para a aplicacao React/Vite

Os artefatos de infraestrutura ficam em `infra/terraform/`.

## Servicos locais

A base atual assume estes servicos durante o desenvolvimento local:

- PostgreSQL em `127.0.0.1:5432`
- Redis em `127.0.0.1:6379`

Esses valores padrao estao documentados em:

- [backend/.env.example](../backend/.env.example)
- [web/.env.example](../web/.env.example)

## Configuracao do backend

1. Copie `backend/.env.example` para `backend/.env`.
2. Instale as dependencias em `backend/`.
3. Inicie a aplicacao NestJS.

Valores padrao atuais:

- porta da API: `3000`
- banco PostgreSQL: `pricely`
- porta do Redis: `6379`
- segredo JWT: valor local definido em `backend/.env.example`

## Configuracao com Docker Compose

O repositorio inclui [docker-compose.yml](../docker-compose.yml) para desenvolvimento
local. A stack sobe:

- `postgres` em `localhost:5433`
- `redis` em `localhost:6380`
- `pgadmin` em `http://localhost:5050`
- `backend` em `localhost:3000`
- `web` em `localhost:5173`

Para iniciar:

```bash
docker compose up --build
```

Para parar:

```bash
docker compose down
```

Para resetar PostgreSQL e Redis:

```bash
docker compose down -v
```

Observacoes:

- O container do backend executa `prisma generate`, o bootstrap seguro de migrations e
  `prisma db seed` antes de iniciar a API em modo de desenvolvimento.
- Para descartar o banco explicitamente, use `docker compose down -v`; subir a stack
  novamente nao executa mais reset implicito.
- A stack de compose e orientada a desenvolvimento local, com volumes montados e banco
  descartavel quando necessario.
- O PgAdmin local usa `admin@pricely.local` / `admin` e ja importa o servidor
  `Pricely PostgreSQL` apontando para o host Docker `postgres`. Quando solicitado,
  use a senha do banco `postgres`.
- A URL de API usada pelo navegador e `http://localhost:3000`.
- Validacao local de referencia em `2026-04-27`:
  - `docker compose up --build -d`
  - backend com `build`, `lint` e testes verdes
  - web com `build`, `lint` e testes verdes
  - mobile com `analyze`, `test` e `build apk --debug` verdes
  - smoke validado para auth, cidades/ofertas publicas, listas, otimizacao e metricas admin

## Configuracao do web

1. Copie `web/.env.example` para `web/.env`.
2. Instale as dependencias em `web/`.
3. Inicie o servidor Vite.

Valores padrao atuais:

- servidor web local: `5173`
- URL base da API: `http://localhost:3000`
- base de autenticacao: `/auth`
- base de cidades publicas: `/regions`

## Configuracao do mobile

1. Garanta Flutter stable com Dart 3 instalado.
2. Instale as dependencias em `mobile/`.
3. Rode o app em emulador ou dispositivo.

Os valores padrao do mobile ficam centralizados em
[api_environment.dart](../mobile/lib/core/networking/api_environment.dart):

- URL base da API: `http://10.0.2.2:3000`
- base de autenticacao: `/auth`
- base de cidades publicas: `/regions`

Exemplo de override para dispositivo fisico ou host alternativo:

```bash
flutter run --dart-define=PRICELY_API_BASE_URL=http://192.168.0.10:3000
```

Push (Firebase Cloud Messaging) só liga quando o build traz a configuração do app no
Firebase; sem ela o app funciona normal e não pede permissão de notificação. Nada disso
fica em arquivo no repositório:

```bash
flutter run \
  --dart-define=FIREBASE_API_KEY=... \
  --dart-define=FIREBASE_PROJECT_ID=... \
  --dart-define=FIREBASE_MESSAGING_SENDER_ID=... \
  --dart-define=FIREBASE_ANDROID_APP_ID=... \
  --dart-define=FIREBASE_IOS_APP_ID=...
```

O identificador do app é `dev.grmeireles.pricely` (Android e iOS). No iOS, o push ainda
precisa da capability "Push Notifications" no Xcode (com a conta Apple) e da chave APNs
enviada ao projeto Firebase.

## Notas

- Os valores de ambiente devem continuar local-first, salvo quando uma task pedir algo
  hospedado explicitamente.
- Novas variaveis devem ser refletidas nos respectivos `.env.example`.
- O Prisma e a fonte de verdade para schema relacional e fluxo de banco em
  `backend/prisma/`.
- Observabilidade local usa logs Pino estruturados no backend. Ajuste `LOG_LEVEL`
  quando precisar de mais detalhe, mas nao registre payloads brutos de recibos,
  senhas, tokens, CPF, nome ou endereco.
- As metricas da busca publica ficam persistidas no PostgreSQL por
  `PUBLIC_SEARCH_METRICS_RETENTION_DAYS` e podem ser consultadas por admins em
  `GET /admin/metrics/public-search`. O endpoint inclui p50, p95, volume de 24h/7d,
  fallback e serie de 24 horas.
- O alerta de SLO so fica ativo depois da amostra minima e quando o p95 ultrapassa
  o alvo configurado. Notificacoes estruturadas respeitam
  `PUBLIC_SEARCH_ALERT_COOLDOWN_MINUTES`. O texto pesquisado nao e persistido.
- Planos de operacao e deploy estao em:
  - [Pino logging](observability/pino-logging-plan.md)
  - [Sentry](observability/sentry-plan.md)
  - [Railway](deployment/railway-plan.md)
  - [Terraform](deployment/terraform-roadmap.md)
  - [GitHub Actions](deployment/github-actions.md)
