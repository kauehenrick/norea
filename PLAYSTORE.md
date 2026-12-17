# Publicação na Google Play

O projeto está configurado para publicar o package `com.kaue.norea` como Android App Bundle (`.aab`). Esse identificador é permanente após o primeiro envio: confirme que ele está disponível no Play Console antes de criar o app. Builds locais usam `com.kaue.norea.dev`, portanto não entram em conflito com o APK de distribuição assinado pelo EAS.

## Custo e caminhos de build

A conta Google Play Developer exige uma taxa única de registro de **US$ 25**. A Google também pode
solicitar verificação de identidade; conversão cambial e impostos eventualmente aplicáveis não fazem
parte dessa taxa. Consulte o [guia oficial do Play Console](https://support.google.com/googleplay/android-developer/answer/6112435).

Há três caminhos, nesta ordem de preferência:

1. `npm run build:local`: APK local de desenvolvimento (`com.kaue.norea.dev`), sem EAS e sem custo de quota. Use para validar mudanças no aparelho.
2. `npm run build:apk`: APK interno com o package oficial, assinado pelo EAS. Use somente quando uma versão estiver pronta para distribuição e atualização do Norea já instalado.
3. `npm run build:play`: AAB para a Play Store. Esta opção fica **reservada e bloqueada por padrão**; deve ser desconsiderada durante o desenvolvimento normal.

Os comandos de build e submissão da terceira opção não iniciam nada por acidente. Depois de pagar a taxa, concluir a verificação e decidir publicar, a confirmação explícita é:

```bash
NOREA_ENABLE_PLAY_STORE=1 npm run build:play
NOREA_ENABLE_PLAY_STORE=1 npm run submit:play
```

Não use a terceira opção para testes. Ela não é necessária para instalar APKs no aparelho.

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

4. Gere o AAB de produção somente após concluir o registro da conta:

   ```bash
   NOREA_ENABLE_PLAY_STORE=1 npm run build:play
   ```

5. No Play Console, complete a ficha da loja, classificação de conteúdo, formulário de segurança de dados e política de privacidade. Declare que os dados de estudo ficam no dispositivo e que o backup só é exportado manualmente pelo usuário. Faça o primeiro envio pelo teste interno.

   O app declara `USE_EXACT_ALARM` para tocar o alerta de fim de foco/pausa no horário exato com a tela desligada. Na declaração de permissões de alarme do Play Console, informe que o Norea é um app de timer (Pomodoro) e que o alarme é a função principal visível ao usuário.

6. Para enviar uma build aprovada pelo EAS ao teste interno:

   ```bash
   NOREA_ENABLE_PLAY_STORE=1 npm run submit:play
   ```

   Antes do primeiro envio automatizado, crie uma conta de serviço no Google Cloud, vincule-a ao Play Console e conceda a ela acesso ao app. Depois, associe a chave de serviço ao projeto no painel da Expo. A chave não deve ser adicionada ao repositório.

## Materiais necessários para a ficha

- Ícone de alta resolução: `assets/icon.png` (1024 × 1024 px; pronto para exportação a 512 × 512 px).
- Pelo menos duas capturas de tela reais do app.
- E-mail de suporte.
- URL pública da política de privacidade baseada em `PRIVACY_POLICY.md`.

O app guarda progresso e preferências somente no dispositivo. Exportar backup é uma ação manual do usuário.
