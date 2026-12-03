# Contribuindo com o Norea

Obrigado por ajudar a manter o Norea rápido, simples e privado.

## Antes de começar

1. Abra uma issue para mudanças grandes ou que alterem o comportamento do produto.
2. Não adicione dependências, telemetria, login ou serviços remotos sem uma justificativa explícita.
3. Não envie backups, bancos SQLite reais, nomes de usuários, capturas com dados pessoais, tokens, certificados ou chaves.

## Ambiente local

```bash
npm install
npm start
```

Antes de enviar um pull request:

```bash
npm run quality
npm run check
```

## Convenções

- Use componentes funcionais, hooks e TypeScript estrito formatado pelo Prettier.
- Use os tokens em `src/theme/tokens.ts`; não repita cores, raios ou espaçamentos soltos.
- Adicione textos visíveis em Português, English e Español.
- Mantenha o timer local-first. Não grave no SQLite ou SecureStore a cada segundo.
- Trate backups como entrada não confiável e valide formato, versão, limites e tipos antes de persistir.
- Inclua testes em `src/**/*.test.ts(x)` ao mudar regras de negócio, datas, traduções ou tokens.

## Pull requests

Explique o problema, a solução e como foi validada. Prefira PRs pequenos e focados. Mudanças em timer, SQLite, backup ou tela bloqueada devem informar os fluxos manuais testados.

## Publicação

Não execute builds de produção, submissões à Play Store ou mudanças de identificador Android em um pull request comum. Veja [PLAYSTORE.md](PLAYSTORE.md).
