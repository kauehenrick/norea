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

## Decisões de manutenção

- `App.js` reúne a interface atual; regras puras devem ficar em `src/utils/` e receber testes.
- Serviços nativos e de armazenamento devem ficar em `src/services/` quando crescerem além da tela principal.
- Toda mudança precisa preservar modo offline, áreas seguras e a navegação flutuante.
