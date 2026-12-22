# Release do app iOS

O workflow **Mobile release (iOS)** (`.github/workflows/mobile-release-ios.yml`, disparo
manual, runner macOS) gera o IPA assinado para a App Store Connect / TestFlight. O IPA sai
como artefato do workflow; o envio é manual (Transporter ou `xcrun altool`).

> O caminho assinado ainda não rodou de verdade: depende da conta Apple Developer. O ensaio
> (compilação de release sem assinatura) roda nos PRs que mexem em `mobile/ios/`.

## Na conta Apple Developer (uma vez)

1. **App ID** `dev.grmeireles.pricely` com a capability **Push Notifications**. O projeto já
   declara `aps-environment` em `ios/Runner/Runner.entitlements`; a exportação para a loja troca
   o valor para `production`.
2. **Chave APNs** (Keys → `+` → Apple Push Notifications service). Envie o arquivo `.p8`, o Key ID
   e o Team ID no console do Firebase (Configurações do projeto → Cloud Messaging → app iOS).
   Sem isso o FCM não entrega push no iPhone.
3. **Certificado Apple Distribution**: gere, baixe e exporte do Keychain como `.p12` com senha.
4. **Perfil de provisionamento App Store** para o App ID acima, com esse certificado.
5. **App** na App Store Connect com o mesmo bundle id.

## Segredos do repositório

| Segredo | Valor |
|---|---|
| `IOS_DISTRIBUTION_CERTIFICATE_BASE64` | `base64 -i certificado.p12` |
| `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD` | senha do `.p12` |
| `IOS_PROVISIONING_PROFILE_BASE64` | `base64 -i perfil.mobileprovision` |
| `IOS_TEAM_ID` | Team ID (10 caracteres) |

Push: variável `FIREBASE_IOS_APP_ID` (app iOS no Firebase), junto com as que o Android já usa
(`FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_MESSAGING_SENDER_ID`). A API é a da
variável `VITE_API_BASE_URL`.

## Gerar um release

1. Actions → **Mobile release (iOS)** → *Run workflow* no `master`.
2. Baixe o artefato `pricely-ios-<n>` e envie o `.ipa` para a App Store Connect.

O número de build é o número da execução do workflow; a versão exibida vem de `version:` no
`mobile/pubspec.yaml`. Marcar *rehearsal* compila sem assinatura e não gera IPA.

## Ficha da loja

Mesmos links do Android: política de privacidade em `/privacidade` e exclusão de conta em
`/excluir-conta`. A App Store também pede a exclusão de conta dentro do app, que já existe
(perfil → Excluir conta).
