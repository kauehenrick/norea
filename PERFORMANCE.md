# Verificação de performance

Faça medições em uma build de produção ou preview instalada em um aparelho físico. O Expo Go e o modo de desenvolvimento não representam o desempenho final.

## Checklist

1. Gere uma APK de teste com `npm run build:preview` e instale-a no aparelho.
2. Com o aparelho conectado por USB, meça o início a frio com `npm run perf:launch:android` três vezes e compare a média.
3. Inicie um foco, navegue até Progresso e Perfil enquanto o cronômetro continua ativo. A interface deve continuar responsiva e o histórico não deve redesenhar a cada segundo.
4. Teste importação, remoção individual e limpeza de um mês com uma base de pelo menos mil sessões.
5. Use o Android Studio Profiler para investigar quedas de frames, memória crescente ou acessos excessivos ao banco.

## Critérios de aceite

- Sem travamento perceptível ao trocar de aba durante o timer.
- Memória estabiliza depois de navegar repetidamente entre as três telas.
- Exclusão individual não regrava todo o histórico.
- Backup e restauração continuam funcionando sem acesso à rede.
- O SecureStore não recebe gravações a cada segundo: o timer é recuperado pelo timestamp salvo nas transições de estado.

# Histórico local em escala

- As durações são persistidas como segundos inteiros e os totais usam `SUM` no SQLite, evitando arredondamento acumulado no JavaScript.
- As consultas de dia e mês usam um intervalo semiaberto (`início <= sessão < próximo período`) sobre o índice de data, inclusive em mudanças de horário de verão.
- A lista de histórico carrega 100 sessões por vez. Totais, quantidade de sessões e sequência não dependem de todos os itens renderizados.
- O campo de dia local indexado é usado para calcular a sequência sem varrer cada sessão individualmente.
