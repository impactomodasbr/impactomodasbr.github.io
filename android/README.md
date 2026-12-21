# Aplicativo Android — Dados da Loja

Aplicativo para mudar telefone, Instagram, endereço e horários do site pelo
celular, sem abrir issue e sem editar código. Ele fala direto com a API do
GitHub usando o login de código de dispositivo (device flow); não existe
servidor nem Worker.

## Para quem vai usar

1. Instale o APK baixado em **Releases** (o Android vai pedir para permitir
   instalação de apps de fora da Play Store).
2. Abra o app e toque em **Entrar com GitHub**.
3. Toque em **Abrir GitHub**, entre na sua conta e digite o código mostrado.
   Autorize o acesso e volte para o app.
4. Edite os dados e toque em **Salvar dados**. O site atualiza em até 1 minuto.

Só contas com permissão de escrita no repositório conseguem salvar. O login
guarda um token de acesso no aparelho (some ao tocar em **Sair**) e usa o
escopo `public_repo`, o mínimo para gravar em um repositório público.

## Configuração única (para publicar o APK)

1. No GitHub, abra **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Nome: `Impacto Modas Dados`. Homepage: `https://impactomodasbr.github.io/`.
   Authorization callback URL: `https://impactomodasbr.github.io/` (não é usada
   pelo device flow, mas o formulário exige).
3. Marque **Enable Device Flow** e cadastre.
4. Copie o **Client ID** (o Client Secret não é usado) e coloque em
   `android/gradle.properties`:

   ```
   impacto.oauthClientId=SEU_CLIENT_ID
   ```

5. O workflow `.github/workflows/android.yml` compila o APK em todo pull request
   que mexe em `android/` ou `js/store-data.js` e guarda o artefato
   `impacto-modas-dados-apk`. Ao enviar uma tag `app-v1` (ou outra `app-v*`), ele
   publica o APK na página de Releases do repositório.

O APK de release é assinado com um keystore guardado nos secrets do repositório
(`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`). Se os secrets não existirem, a compilação usa a chave
de debug e serve apenas para teste.

## Estrutura

- `app/src/main/java/.../MainActivity.java`: WebView, ponte nativa, device flow
  do GitHub e requisições HTTP para `api.github.com`.
- `app/src/main/assets/index.html` e `app.js`: formulário e lógica de tela,
  reutilizando `js/store-data.js` (copiado na compilação).
- `app/build.gradle`: configuração do APK e assinatura.
