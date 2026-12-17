# Arquitetura do Norea

## Limites de dados

O app não depende de rede. O SQLite é a fonte de verdade das sessões; SecureStore mantém somente preferências e um snapshot pequeno do timer em andamento. O AsyncStorage existe apenas para migração de instalações antigas.

```text
Timer ── transição relevante ──> SecureStore + notificação Android
Sessão finalizada ─────────────> SQLite
Progresso ── consulta por dia/mês ──> SQLite indexado
Backup manual ────────────────> JSON escolhido pela pessoa usuária
```

## Escala do histórico

Cada sessão guarda duração em segundos inteiros, data ISO e um dia local indexado. O Progresso usa:

- intervalo semiaberto para dias e meses, evitando duplicidade em limites de data;
- `SUM` e `COUNT` no SQLite para totais consistentes;
- índice por instante de conclusão para listar o período selecionado;
- índice por dia local para a sequência de estudos;
- páginas de 100 sessões na lista, em vez de manter todo o histórico em memória.

Backups aceitam até 8 MB e 50 mil sessões. O arquivo deve ter a versão suportada e todos os campos válidos antes que a transação de restauração substitua os dados locais.

## Android nativo

`plugins/withNoreaPrivacy.js` concentra ajustes gerados pelo Expo: privacidade Android, compatibilidade de páginas de 16 KB, otimização de release e atalho de foco. Não edite `android/` manualmente; ele é regenerado pelo Prebuild.

O release usa R8 e remoção de recursos para reduzir o APK. O Notifee embute Room/WorkManager, que instanciam classes `*_Impl` por reflexão; as regras `-keep` adicionadas pelo plugin em `proguard-rules.pro` as preservam. Ao atualizar o Notifee, valide no aparelho os fluxos pausar, continuar e finalizar da notificação.

Com a tela desligada o Android suspende o JavaScript, então o timer não depende de ticks:

- o tempo restante é calculado pelo relógio (`endsAt`) e recalculado ao voltar ao app;
- o fim do foco e o da pausa são agendados como alarmes exatos (`USE_EXACT_ALARM`) via Notifee, que tocam mesmo em Doze ou com o app fechado; pausar ou finalizar os cancela;
- ao reabrir, a sessão é registrada no horário real de término e a pausa é descontada do tempo já decorrido.

As ações da notificação rodam em segundo plano sem Activity, por isso `showLockScreenTimer` só pede permissão de notificação com o app em primeiro plano.

## Decisões de manutenção

- O app é escrito em TypeScript estrito; `npm run typecheck` faz parte de `npm run quality`.
- `App.tsx` mantém o estado do timer e orquestra as telas; telas ficam em `src/screens/` e componentes em `src/components/`.
- Regras puras ficam em `src/utils/` e recebem testes; a validação de backups (entrada não confiável) fica em `src/utils/sanitize.ts`.
- Acesso a SQLite, SecureStore e AsyncStorage fica em `src/storage/`; integrações nativas e de arquivos em `src/services/`.
- Toda mudança precisa preservar modo offline, áreas seguras e a navegação flutuante.
