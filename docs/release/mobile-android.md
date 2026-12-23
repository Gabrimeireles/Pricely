# Release do app Android

O workflow **Mobile release (Android)** (`.github/workflows/mobile-release.yml`, disparo
manual) gera o pacote assinado (`app-release.aab`) para enviar à Play Store. O pacote sai
como artefato do workflow; o envio ao Play Console é manual.

## Chave de upload (uma vez)

A Play Store usa *Play App Signing*: o Google guarda a chave que assina o app para os
aparelhos, e nós assinamos cada envio com uma **chave de upload**. Crie a chave numa máquina
sua, guarde o arquivo e as senhas num cofre (perdê-la exige pedir ao Google uma troca):

```bash
keytool -genkeypair -v -keystore pricely-upload.jks -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

Segredos do repositório (Settings → Secrets and variables → Actions):

| Segredo | Valor |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 pricely-upload.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | senha do keystore |
| `ANDROID_KEY_ALIAS` | `upload` (ou o alias usado) |
| `ANDROID_KEY_PASSWORD` | senha da chave |

Configuração do push (opcional; sem ela o app funciona sem push): segredo
`FIREBASE_API_KEY` e variáveis `FIREBASE_PROJECT_ID`, `FIREBASE_MESSAGING_SENDER_ID` e
`FIREBASE_ANDROID_APP_ID`, do app `dev.grmeireles.pricely` no projeto Firebase. O app usa a
API pública da variável `VITE_API_BASE_URL`, a mesma do web.

## Gerar um release

1. Actions → **Mobile release (Android)** → *Run workflow* no `master`.
2. Baixe o artefato `pricely-android-<n>` e envie o `app-release.aab` no Play Console.

O número de build (`versionCode`) é o número da execução do workflow, então cresce
sozinho; a versão exibida (`versionName`) vem de `version:` no `mobile/pubspec.yaml` e é
mudada à mão quando quiser.

**Ensaio:** marcar *rehearsal* assina com uma chave descartável criada no próprio job, sem
nenhum segredo. Serve para provar que o build de release funciona; esse AAB não serve para
a loja. PRs que mexem no workflow ou em `mobile/android/` rodam o ensaio sozinhos.

## Build local

Crie `mobile/android/key.properties` (já ignorado pelo git):

```properties
storeFile=/caminho/para/pricely-upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Sem a chave, `flutter build appbundle` / `flutter build apk --release` falham com uma
mensagem explicando o que falta; `flutter run` e os builds de debug não precisam dela.

## Ficha da loja

- Política de privacidade: `https://pricely.grmeireles.dev/privacidade`.
  O contato é `PRIVACY_CONTACT_EMAIL` em `web/src/public/privacy-page.tsx`. Revise o texto antes
  do primeiro envio: ele foi escrito a partir do código e não passou por revisão jurídica.
- Exclusão de conta: a Play Store exige que o app e uma página web permitam apagar a conta
  (issue própria).
- Permissões declaradas: localização aproximada e precisa (lojas e preços perto de você),
  câmera (ler o QR code da nota fiscal) e notificações (avisos de preço, notas e listas).
- Formulário de segurança de dados: os dados coletados e o motivo estão na política de
  privacidade.
