# Changelog

Todas as mudanças relevantes do EntraAí. Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versionamento [SemVer](https://semver.org/lang/pt-BR/).

## [1.0.0] - 2026-12-12

Primeira versão pública.

### Adicionado

- **Acesso:** login com Google aberto a qualquer conta, com espaço de dados privado por conta (`usuarios/{uid}`) e regras do Firestore que impedem o acesso a dados de outras contas.
- **Cadastro:** titular e convidados, número de ordem sequencial e código único por pessoa, com transações para evitar números repetidos.
- **Configuração:** aba para nome do evento, empresa e campos a coletar (WhatsApp, e-mail, CPF com validação, cargo, empresa/setor, observações e até 5 campos personalizados).
- **Credencial:** imagem PNG com nome do evento, número, nome e QR Code. O QR leva só o código único; os dados extras nunca aparecem na imagem.
- **WhatsApp:** compartilhamento da credencial pela folha de compartilhamento do celular ou pelo WhatsApp Web no computador.
- **Lista:** tempo real, ordem alfabética, busca (nome, número e dados extras), filtros e exibição dos dados extras. Quem já entrou aparece em verde, com o horário.
- **Portaria:** leitor de QR Code com confirmação de presença, bloqueio de QR já utilizado e validação manual por número ou código.
- **Exclusão** de um ou de todos os cadastros, com confirmação (excluir todos reinicia a numeração).
- **Backup** em JSON e CSV (com colunas dos campos extras).
- **Visual** Material You / One UI, com barra de navegação inferior, e **modo escuro** automático, claro ou escuro.
- **PWA:** manifesto, ícones (incluindo maskable) e service worker com abertura offline da tela.
- **Distribuição:** configuração fora do código (`config.js` gerado na Vercel a partir de `FIREBASE_CONFIG`), regras em `firestore.rules`, workflow de Release e guia para gerar o APK (TWA).

[1.0.0]: https://github.com/eusougeovani/entraai/releases/tag/v1.0.0
