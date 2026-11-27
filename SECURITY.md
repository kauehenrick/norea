# Política de Segurança

## Dados e escopo

O Norea funciona localmente. Sessões ficam no SQLite do aparelho; preferências e o timer ativo usam o armazenamento seguro do sistema. Backups JSON são criados somente quando a pessoa usuária solicita.

Nunca inclua em issues ou pull requests:

- Backups JSON, bancos SQLite ou capturas de tela com histórico real.
- Tokens, chaves de API, certificados, keystores ou contas de serviço.
- Nome, e-mail ou qualquer outro dado identificável de usuários.

## Relato responsável

Não publique detalhes exploráveis de uma vulnerabilidade em uma issue. Use o recurso de _private vulnerability reporting_ do repositório, quando habilitado, ou peça ao mantenedor um canal privado. Inclua uma descrição mínima, versões afetadas e passos de reprodução sem dados reais.

## Escopo técnico

- O backup importado é uma entrada não confiável e precisa respeitar os limites e a versão aceitos pelo app.
- As chaves de `expo-secure-store` devem conter apenas caracteres válidos.
- Arquivos de credencial são ignorados pelo Git e não devem ser recuperados do histórico para fins de desenvolvimento.
- Identificadores de aplicativo e de projeto são públicos; eles não são credenciais.
