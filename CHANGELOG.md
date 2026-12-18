# Changelog

Todas as mudanças relevantes do EntraAí. Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versionamento [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- **Visual:** nova paleta (creme, verdes pastel e verde-escuro, com toque mostarda) e tela de entrada com ilustração: no celular a imagem fica no topo com uma curva sobre a folha do formulário; no computador, a imagem fica ao lado.
- **Vários eventos por conta:** crie, troque, arquive/restaure e exclua eventos em **Config**; o "Meu evento" continua sendo o evento principal. Cada evento tem cadastros, dados pessoais, campos e numeração próprios, e a equipe da conta vale para todos eles. Evento arquivado fica somente leitura na tela.
- **Som no Scanner:** sons gerados no próprio aparelho ao ler o QR, confirmar a presença e negar um acesso. Liga e desliga em **Config → Scanner**, com botão **Testar som**.

## [1.0.0] - 2026-12-12

Primeira versão pública.

### Adicionado
- **Acesso:** login com Google aberto a qualquer conta, com espaço de dados privado por conta (`usuarios/{uid}`) e regras do Firestore que impedem o acesso a dados de outras contas.
- **Equipe:** o dono convida outras contas Google pelo e-mail, como **Administrador** ou **Validador**, com convite por compartilhamento, escolha do evento e remoção imediata do acesso. As regras do Firestore garantem o que cada papel pode fazer.
- **Privacidade:** os dados pessoais (CPF, WhatsApp, e-mail e demais campos) ficam em `privado`, legível só por dono e administradores; o Validador não os recebe. Cadastros antigos são migrados automaticamente.
- **Cadastro:** titular e convidados, número de ordem sequencial e código único por pessoa, com transações para evitar números repetidos.
- **Configuração:** aba para nome do evento, empresa e campos a coletar (WhatsApp, e-mail, CPF com validação, cargo, empresa/setor, observações e até 5 campos personalizados).
- **Credencial:** imagem PNG com nome do evento, número, nome e QR Code. O QR leva só o código único; os dados extras nunca aparecem na imagem.
- **WhatsApp:** compartilhamento da credencial pela folha de compartilhamento do celular ou pelo WhatsApp Web no computador.
- **Lista:** tempo real, ordem alfabética, busca (nome, número e dados extras), filtros, folha de detalhes por pessoa, estado de carregamento e tela vazia. Quem já entrou aparece em verde, com o horário.
- **Scanner:** leitor de QR Code com confirmação de presença, aviso de sucesso que libera o próximo, bloqueio de QR já utilizado e validação manual por número ou código.
- **Exclusão** de um ou de todos os cadastros, com confirmação (excluir todos reinicia a numeração).
- **Backup** em JSON e CSV (com colunas dos campos extras).
- **Visual e marca:** novo cabeçalho com logo, avatar, empresa e barra de progresso de presença; novo nome gráfico, tela de entrada e slogan "Credenciamento sem fila"; estilo Material You / One UI com barra de navegação inferior; **modo escuro** automático, claro ou escuro.
- **PWA:** manifesto, ícones (incluindo maskable) e service worker com abertura offline da tela.
- **Distribuição:** configuração fora do código (`config.js` gerado na Vercel a partir de `FIREBASE_CONFIG`), regras em `firestore.rules`, workflow que anexa o site às Releases e guia para gerar o APK (TWA).

[1.0.0]: https://github.com/eusougeovani/entraai/releases/tag/v1.0.0
