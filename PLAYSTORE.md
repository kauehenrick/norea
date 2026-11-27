# Publicação na Google Play

O projeto está configurado para publicar o package `com.kaue.norea` como Android App Bundle (`.aab`). Esse identificador é permanente após o primeiro envio: confirme que ele está disponível no Play Console antes de criar o app. Builds locais usam `com.kaue.norea.dev`, portanto não entram em conflito com o APK de distribuição assinado pelo EAS.

## Primeiro envio

1. Crie a conta Google Play Developer e um app com o mesmo package name. Configure um e-mail de suporte que será exibido na ficha da loja.
2. Crie ou entre em uma conta Expo:

   ```bash
   npx eas-cli@latest login
   ```

3. Vincule o projeto à conta Expo e deixe o EAS criar/guardar a chave de assinatura Android. Identificadores de projeto podem permanecer em `app.json`; eles não substituem chaves de acesso e não devem ser usados como segredo.

   ```bash
   npx eas-cli@latest build:configure
   npx eas-cli@latest credentials:configure-build --platform android --profile production
   ```

4. Gere o AAB de produção:

   ```bash
   npm run build:play
   ```

5. No Play Console, complete a ficha da loja, classificação de conteúdo, formulário de segurança de dados e política de privacidade. Declare que os dados de estudo ficam no dispositivo e que o backup só é exportado manualmente pelo usuário. Faça o primeiro envio pelo teste interno.

6. Para enviar uma build aprovada pelo EAS ao teste interno:

   ```bash
   npm run submit:play
   ```

   Antes do primeiro envio automatizado, crie uma conta de serviço no Google Cloud, vincule-a ao Play Console e conceda a ela acesso ao app. Depois, associe a chave de serviço ao projeto no painel da Expo. A chave não deve ser adicionada ao repositório.

## Materiais necessários para a ficha

- Ícone de alta resolução: `assets/icon.png` (1024 × 1024 px; pronto para exportação a 512 × 512 px).
- Pelo menos duas capturas de tela reais do app.
- E-mail de suporte.
- URL pública da política de privacidade baseada em `PRIVACY_POLICY.md`.

O app guarda progresso e preferências somente no dispositivo. Exportar backup é uma ação manual do usuário.
