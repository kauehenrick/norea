# Norea

<p align="center">
  <img src="assets/icon.png" width="112" alt="Ícone do Norea" />
</p>

<p align="center">Pomodoro minimalista, local e privado para estudar com atenção.</p>

<p align="center"><strong>React Native</strong> · <strong>Expo</strong> · <strong>Android</strong></p>

## Princípios

- Local-first: histórico, preferências e timer funcionam sem rede.
- Privado por padrão: não há login, analytics, anúncios ou servidor próprio.
- Leve: o histórico é consultado por período no SQLite e renderizado em páginas.
- Simples: foco, pausas e progresso com o mínimo de distrações.

## Recursos

- Timer de foco, pausa, continuação e finalização, com segundos.
- Pausas curtas automáticas e pausa longa configurável a cada N focos.
- Histórico por dia e mês, sequência de dias, resumo compartilhável e exclusão por período.
- Backup manual em JSON, validado antes da restauração.
- Perfil local, modo escuro e Português, English e Español.
- Controles Android na notificação e tela bloqueada.

## Privacidade

Os dados permanecem no dispositivo:

| Dado                       | Armazenamento                      |
| -------------------------- | ---------------------------------- |
| Sessões concluídas         | SQLite local                       |
| Preferências e timer ativo | Armazenamento seguro do sistema    |
| Backup                     | Arquivo JSON exportado manualmente |

O app bloqueia backup automático do Android. Um backup exportado pode conter o nome e o histórico de estudo; compartilhe-o somente com serviços confiáveis. Leia a [política de privacidade](PRIVACY_POLICY.md).

## Começar

Pré-requisitos: Node.js 20+, Android SDK/JDK e um emulador ou aparelho Android com depuração USB.

```bash
npm install
npm start
```

Para um aparelho conectado:

```bash
npm run device
```

Para o Expo Go:

```bash
npm run dev
```

## Qualidade

```bash
npm run quality
npm run check
```

`quality` verifica formatação, lint, tipos (TypeScript) e testes. Novas regras de negócio precisam de testes correspondentes.

## Arquitetura

```text
App.tsx                   estado do app, timer e orquestração das telas
index.ts                  ações da notificação em segundo plano
src/
  components/             componentes reutilizáveis e modais
  hooks/                  progresso/histórico e transição de telas
  i18n/                   idiomas
  screens/                telas Timer, Progresso e Perfil
  services/               tela bloqueada e arquivos de backup
  storage/                SQLite, preferências e timer ativo
  theme/                  tokens visuais e estilos
  types/                  tipos compartilhados
  utils/                  datas, períodos, validação e regras puras
assets/brand/             marca Norea
plugins/                  configuração nativa gerenciada pelo Expo
scripts/                  geração de assets locais
docs/                     documentação de arquitetura
```

O [guia de arquitetura](docs/ARCHITECTURE.md) descreve os limites de dados, índices SQLite e decisões de performance. Consulte também [PERFORMANCE.md](PERFORMANCE.md).

## Scripts úteis

| Comando               | Uso                                                               |
| --------------------- | ----------------------------------------------------------------- |
| `npm start`           | Compila e abre no Android local.                                  |
| `npm run device`      | Instala e abre em um aparelho Android conectado.                  |
| `npm run dev`         | Inicia o Expo Go no Android.                                      |
| `npm run quality`     | Roda Prettier, ESLint e testes.                                   |
| `npm run check`       | Executa o Expo Doctor.                                            |
| `npm run build:local` | Gera APK ARM64 local de desenvolvimento, sem consumir cota EAS.   |
| `npm run build:apk`   | Gera APK oficial interno assinado pelo EAS; use só para releases. |
| `npm run build:play`  | Terceira opção reservada para a Play Store; bloqueada por padrão. |

Para evitar consumir a cota de builds, valide mudanças com `npm start` ou `npm run build:local`.
O caminho de Play Store permanece configurado, porém não executa sem confirmação explícita após o
registro da conta. Veja [PLAYSTORE.md](PLAYSTORE.md).

## Contribuir

Contribuições são bem-vindas. Leia [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir uma issue ou pull request. Para relatar uma vulnerabilidade, siga [SECURITY.md](SECURITY.md) e não publique dados de backup, tokens ou chaves em uma issue.

## Licença

Distribuído sob a [Licença MIT](LICENSE).
