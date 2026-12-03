# Guia de contribuição para agentes — Norea

Este repositório contém o Norea, um app React Native/Expo de Pomodoro minimalista. A prioridade é manter a experiência rápida, local, privada e simples.

## Contexto do produto

- O app não possui login nem servidor próprio.
- Sessões concluídas são persistidas localmente em SQLite.
- Preferências e o estado de um timer em andamento usam `expo-secure-store`.
- O backup é manual, em JSON, e pode conter dados pessoais do usuário. Não envie, registre ou exponha esse conteúdo.
- O Android tem controles de timer em notificação/tela bloqueada via Notifee.
- O identificador Android de produção é `com.kaue.norea`. Não o altere depois de uma publicação na Play Store.

## Estrutura relevante

```text
App.tsx                        Estado do timer/configurações e orquestração das telas
index.ts                       Entrada para ações da notificação em segundo plano
src/screens/                   Telas Timer, Progresso e Perfil
src/components/                Componentes reutilizáveis, modais e barra de navegação
src/hooks/                     useProgress (histórico/período) e useScreenTransition
src/storage/                   SQLite (database.ts) e SecureStore/AsyncStorage (preferences.ts)
src/services/lockScreenTimer.ts Integração de notificação e tela bloqueada Android
src/services/backup.ts         Exportação/importação de arquivos de backup
src/utils/                     Regras puras de datas, períodos, timer e validação; manter cobertas por testes
src/types/                     Tipos compartilhados (Session, Settings, TimerSnapshot...)
src/constants.ts               Chaves de armazenamento, padrões e limites
src/i18n/translations.ts       Textos em pt, en e es (en/es tipados contra pt)
src/theme/tokens.ts            Tokens semânticos de cor, espaçamento e raio
src/theme/styles.ts            Estilos derivados dos tokens
plugins/withNoreaPrivacy.js    Configuração nativa de privacidade Android
docs/ARCHITECTURE.md           Limites de dados e decisões de escala
CONTRIBUTING.md                Processo para contribuições externas
SECURITY.md                    Relato responsável e limites de dados
app.config.js / app.json       Configuração Expo, permissões e identificadores Android
eas.json                       Perfis EAS de preview e produção
```

## Regras de implementação

1. Preserve a filosofia local-first: nenhuma mudança deve depender de rede para timer, histórico, backup ou configurações.
2. Use apenas tokens de `src/theme/tokens.ts` para novas cores, espaçamentos e raios. Adicione tokens semânticos em vez de valores soltos repetidos.
3. Toda nova string visível deve ser adicionada aos três idiomas (`pt`, `en`, `es`) em `src/i18n/translations.ts`; o TypeScript acusa chaves ausentes em en/es.
4. Preserve áreas seguras e a barra de navegação flutuante. Elementos interativos não devem ficar atrás de notch, barra do sistema ou navegação Android.
5. Não atualize o histórico, SQLite ou telas inativas a cada segundo do cronômetro. Prefira estado derivado, `memo`/`useMemo` e componentes isolados quando necessário.
6. Não grave em SecureStore a cada tick. Persista apenas transições relevantes (início, pausa, retomada, finalização) e recupere o tempo pelo timestamp.
7. Chaves de `expo-secure-store` só podem ter letras, números, `.`, `-` e `_`; nunca use `@`, espaços, barras ou chaves vazias.
8. Ao alterar ações de tela bloqueada, valide os três fluxos: pausar, continuar e finalizar. Finalizar deve abrir o app e salvar corretamente a sessão.
9. Backups importados são entrada não confiável: valide formato, tipos, limites e versões antes de escrever no armazenamento local.
10. Não adicione credenciais, chaves, arquivos `.keystore`, `.jks` ou contas de serviço ao repositório. Eles já são ignorados pelo Git.

## Estilo e formatação

- TypeScript estrito (`npm run typecheck`), com aspas simples, vírgula final e largura de 100 colunas, conforme `.prettierrc.json`.
- Use componentes funcionais e hooks React.
- Evite dependências novas sem necessidade clara; elas aumentam tamanho de bundle e risco de manutenção.
- Evite mudanças manuais em `android/`: ele é gerado pelo Expo Prebuild e ignorado. Prefira `app.json` ou um config plugin em `plugins/`.
- Não altere `package-lock.json` manualmente; use `npm install` ao modificar dependências.

## Testes

Adicione ou atualize testes em `src/**/*.test.ts(x)` sempre que mudar regras de negócio, formatação, traduções ou tokens. Para componentes novos, use `@testing-library/react-native`.

Execute antes de concluir qualquer mudança:

```bash
npm run format:check
npm run lint
npm test
npm run check
```

Para a validação completa (preferida):

```bash
npm run quality
npm run check
```

`npm run quality` executa Prettier, ESLint sem avisos, `tsc --noEmit` e testes Jest com cobertura. Não reduza regras de lint nem ignore testes para mascarar falhas; corrija a causa.

## Execução local

```bash
npm install
npm start       # Android local / emulador
npm run device  # Dispositivo Android conectado
npm run dev     # Expo Go no Android
```

Para investigar desempenho de abertura em um aparelho conectado:

```bash
npm run perf:launch:android
```

Consulte `PERFORMANCE.md` para o roteiro de medição em build de produção.

## Build e publicação Android

Antes de publicar, consulte `PLAYSTORE.md`. Os comandos disponíveis são:

```bash
npm run build:local   # APK .dev local; primeira opção para validação sem quota EAS
npm run build:preview # APK interno pelo EAS
npm run build:apk     # Alias explícito para gerar APK instalável
npm run build:play    # Terceira opção reservada, bloqueada por padrão
npm run submit:play   # Terceira opção reservada, bloqueada por padrão
```

Não execute builds de produção ou submissões à Play Store sem solicitação explícita do responsável pelo projeto. Os comandos da terceira opção exigem `NOREA_ENABLE_PLAY_STORE=1`, após a conta Play Console estar registrada e verificada. Antes de uma release, atualize a versão quando necessário, execute a validação completa e faça um teste manual em aparelho físico, incluindo o timer na tela bloqueada, importação/exportação e modo escuro.

## Checklist de entrega

- [ ] Textos traduzidos para pt, en e es.
- [ ] UI usa tokens semânticos e respeita áreas seguras.
- [ ] Persistência continua funcional após fechar e reabrir o app.
- [ ] Timer não causa redesenhos desnecessários em Progresso e Perfil.
- [ ] Testes atualizados e `npm run quality` aprovado.
- [ ] `npm run check` aprovado.
- [ ] Documentação atualizada quando comportamento, permissões, backup ou publicação forem alterados.
