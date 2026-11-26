# Norea

<p align="center">
  <img src="assets/icon.png" width="112" alt="Ícone do Norea" />
</p>

<p align="center">
  Um Pomodoro minimalista para estudar com atenção e acompanhar o tempo que realmente importa.
</p>

<p align="center">
  <strong>React Native</strong> · <strong>Expo</strong> · <strong>Android</strong>
</p>

## Sobre

Norea é um aplicativo de foco pessoal. Ele permite iniciar sessões Pomodoro, pausar, continuar e finalizar quando quiser — sem conta, anúncios ou coleta de dados em servidores.

Todo o histórico fica no dispositivo. Quando quiser trocar de aparelho ou guardar uma cópia, a pessoa pode exportar e importar um backup JSON manualmente.

## Recursos

- Timer Pomodoro com iniciar, pausar, continuar e finalizar.
- Tarefa opcional para cada sessão; sem nome, o registro fica como **Estudo**.
- Contagem precisa de segundos, minutos e horas.
- Histórico por dia ou mês, com remoção individual e limpeza do período selecionado.
- Perfil com nome, modo escuro, idioma e configuração de ciclos.
- Português, English e Español.
- Durações configuráveis para foco, pausa curta e pausa longa.
- Backup manual em JSON, com validação antes de restaurar.
- Controles de foco na tela bloqueada do Android: pausar, continuar e finalizar.
- Fluxo de primeiro acesso simples, sem cadastro.
- Navegação inferior flutuante, com suporte a áreas seguras.

## Privacidade e segurança

Norea foi pensado para funcionar localmente:

- As sessões são guardadas em SQLite no dispositivo.
- Preferências e o estado de uma sessão em andamento usam armazenamento criptografado do sistema.
- O timer é recuperado depois de fechar ou interromper o app.
- Backups são opcionais, manuais e limitados a arquivos JSON validados.
- O Android bloqueia backup automático do sistema; o usuário controla quando exportar seus dados.
- O app não possui login, rastreadores ou sincronização em servidor.

> Um arquivo JSON exportado contém os registros escolhidos pelo usuário. Guarde-o em um local seguro e não compartilhe com pessoas desconhecidas.

## Tecnologias

- [Expo](https://expo.dev/) e React Native
- SQLite com `expo-sqlite`
- Armazenamento seguro com `expo-secure-store`
- `expo-document-picker` e `expo-sharing` para backup
- Manrope, carregada apenas nos pesos usados pela interface

## Pré-requisitos

- Node.js 20 ou superior
- Android Studio com um emulador configurado, ou um celular Android com depuração USB ativada
- JDK e Android SDK configurados para builds locais

## Como executar

Instale as dependências:

```bash
npm install
```

### Emulador Android

Com o emulador aberto:

```bash
npm start
```

Ou:

```bash
npm run android
```

### Celular Android por USB

Com a depuração USB habilitada:

```bash
npm run device
```

### Expo Go

Para desenvolvimento rápido com Expo Go:

```bash
npm run dev
```

## Scripts

| Comando                       | Uso                                                 |
| ----------------------------- | --------------------------------------------------- |
| `npm start`                   | Compila e abre no Android local.                    |
| `npm run android`             | Executa o app Android nativo.                       |
| `npm run device`              | Instala e abre em um aparelho Android conectado.    |
| `npm run dev`                 | Inicia o Expo Go no Android.                        |
| `npm run check`               | Valida a configuração Expo.                         |
| `npm run lint`                | Executa o ESLint sem permitir avisos.               |
| `npm run lint:fix`            | Corrige automaticamente problemas do ESLint.        |
| `npm run format:check`        | Confere a formatação com Prettier.                  |
| `npm run format`              | Formata arquivos compatíveis com Prettier.          |
| `npm test`                    | Executa a suíte de testes unitários.                |
| `npm run test:coverage`       | Executa os testes e gera cobertura em `coverage/`.  |
| `npm run quality`             | Roda formatação, lint e testes com cobertura.       |
| `npm run perf:launch:android` | Mede a abertura a frio do app instalado via ADB.    |
| `npm run build:preview`       | Gera APK de teste pelo EAS.                         |
| `npm run build:play`          | Gera Android App Bundle (`.aab`) para a Play Store. |
| `npm run submit:play`         | Envia uma build EAS para o Play Console.            |

## Estrutura do projeto

```text
.
├── App.js                  # Interface, fluxo de timer e telas principais
├── assets/
│   ├── icon.png            # Ícone do aplicativo
│   └── brand/              # Arquivos vetoriais da marca Norea
├── plugins/
│   └── withNoreaPrivacy.js # Configuração Android de privacidade
├── src/
│   ├── i18n/               # Traduções e idiomas
│   └── theme/              # Tokens semânticos de cor, raio e espaçamento
├── PERFORMANCE.md          # Roteiro de validação de performance
├── PLAYSTORE.md            # Checklist de publicação Android
├── app.json                # Configuração Expo
└── eas.json                # Perfis de build e envio EAS
```

## Persistência de dados

| Dado                          | Armazenamento                       |
| ----------------------------- | ----------------------------------- |
| Sessões concluídas            | SQLite local                        |
| Tema, idioma, nome e durações | Armazenamento seguro do sistema     |
| Sessão em andamento           | Armazenamento seguro do sistema     |
| Backup exportado              | Arquivo JSON escolhido pelo usuário |

O app migra automaticamente instalações antigas que usavam AsyncStorage para SQLite na primeira abertura.

## Qualidade de código

O projeto usa ESLint com a configuração oficial do Expo e Prettier integrado ao lint. Os testes unitários usam Jest com o preset `jest-expo` e Testing Library pronta para testes de componentes.

Antes de abrir um pull request ou gerar uma build, rode:

```bash
npm run quality
npm run check
```

Os testes atuais cobrem regras de formatação de datas, idiomas e tokens visuais. Novas regras de negócio devem receber testes junto à implementação.

## Performance

O timer, Progresso e Perfil são componentes isolados para que o contador não redesenhe o histórico ou as configurações a cada segundo. A lista de sessões usa virtualização e renderiza apenas a janela visível.

Consulte [PERFORMANCE.md](PERFORMANCE.md) para o checklist de medição em aparelho físico e em build de produção.

## Tela bloqueada (Android)

Ao iniciar um foco, Norea mostra uma notificação persistente e pública na tela bloqueada. Ela exibe o cronômetro regressivo e disponibiliza **Pausar** ou **Continuar**, além de **Finalizar**. O botão Finalizar abre o app e conclui a sessão no histórico.

Na primeira sessão, o Android solicitará autorização para enviar notificações. Sem essa permissão, os controles da tela bloqueada não podem ser exibidos.

## Publicação na Google Play

O projeto está preparado para publicar o pacote Android `com.kaue.norea` através do Expo Application Services.

Antes do primeiro envio público, é necessário:

1. Criar o aplicativo com esse mesmo identificador no Google Play Console.
2. Completar ficha da loja, classificação de conteúdo, segurança de dados e política de privacidade.
3. Criar uma conta de serviço do Google e conectá-la à Expo para envio automatizado.
4. Gerar a build com `npm run build:play`.
5. Fazer o primeiro envio para teste interno com `npm run submit:play`.

Veja o passo a passo completo em [PLAYSTORE.md](PLAYSTORE.md).

## Licença

Este repositório ainda não possui uma licença definida. Antes de torná-lo público, escolha uma licença compatível com a forma como você deseja compartilhar o código — por exemplo, MIT para uso aberto e permissivo.
