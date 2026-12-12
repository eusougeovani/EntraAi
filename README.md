<p align="center">
  <img src="docs/logo-horizontal.png" alt="EntraAí" width="420">
</p>

<p align="center">
  <b>Credenciamento e controle de presença em eventos com QR Code único.</b><br>
  Cadastre, gere a credencial, envie pelo WhatsApp, leia na portaria e acompanhe tudo em tempo real.
</p>

<p align="center">
  <a href="https://github.com/eusougeovani/entraai/releases/latest"><img alt="Baixar APK" src="https://img.shields.io/badge/Baixar-APK-0b5d46?style=for-the-badge&logo=android&logoColor=white"></a>
  <a href="https://github.com/eusougeovani/entraai/releases/latest"><img alt="Versão" src="https://img.shields.io/github/v/release/eusougeovani/entraai?style=for-the-badge&color=1fbf7a&label=vers%C3%A3o"></a>
  <a href="LICENSE"><img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-555?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-instal%C3%A1vel-1fbf7a">
  <img alt="Firebase" src="https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&logoColor=black">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-ES6%20modular-F7DF1E?logo=javascript&logoColor=black">
  <img alt="Vercel" src="https://img.shields.io/badge/Hospedagem-Vercel-000?logo=vercel">
</p>

---

## ✨ O que é

O **EntraAí** é um web app (PWA) simples e rápido para controlar a entrada em festas, formaturas, palestras e confraternizações. Cada pessoa recebe uma credencial em imagem com um **QR Code exclusivo**, que só pode ser usado **uma vez**. Cadastros feitos no computador aparecem na hora no celular da portaria, e vice-versa.

<p align="center">
  <img src="docs/exemplo-credencial.png" alt="Exemplo de credencial gerada pelo EntraAí" width="280">
</p>

## 🚀 Funcionalidades

- 🔐 **Login com Google, com espaço privado:** qualquer conta Google pode usar, e cada conta enxerga somente os próprios eventos e cadastros.
- 📝 **Cadastro com convidados:** número de ordem sequencial (`#001`, `#002`…) e um código único por pessoa.
- 🧩 **Campos configuráveis:** além de nome e sobrenome, ative WhatsApp, e-mail, CPF, cargo, empresa/setor, observações ou crie até 5 campos próprios (ex.: "Mesa"). O CPF é validado.
- 🪪 **Credencial em PNG:** nome do evento, número, nome e QR Code. O QR leva **só o código único**; CPF e demais dados ficam no cadastro e **nunca aparecem na imagem**.
- 💬 **Compartilhar no WhatsApp:** no celular, abre a folha de compartilhamento com a imagem; no computador, baixa o PNG e abre o WhatsApp Web na conversa do participante.
- 📋 **Lista em tempo real (A–Z):** busca por nome, número ou dados extras, filtros Todos / Pendentes / Presentes. Quem já entrou aparece em **verde**, com o horário.
- 📷 **Leitor na portaria:** câmera traseira, confirmação com um toque e bloqueio de QR Code repetido ("ACESSO NEGADO — já utilizado por… às…").
- ⌨️ **Validação manual:** digite `#001` ou o código caso a tela do convidado esteja danificada.
- 🗑️ **Exclusão:** apague um cadastro ou todos (com confirmação; "excluir todos" reinicia a numeração).
- 💾 **Backup:** exporte a lista em JSON ou CSV.
- 🌙 **Modo escuro:** automático (segue o celular), claro ou escuro.
- 📲 **Instalável:** funciona como app (PWA / APK) e abre a tela mesmo sem internet.

## 📸 Telas

<table align="center">
  <tr>
    <td align="center"><img src="docs/screenshots/cadastro.png" alt="Cadastro com convidado e campos extras" width="230"><br><sub><b>Cadastro</b><br>titular, convidados e campos extras</sub></td>
    <td align="center"><img src="docs/screenshots/lista.png" alt="Lista de participantes" width="230"><br><sub><b>Lista em tempo real</b><br>busca, filtros e backup</sub></td>
    <td align="center"><img src="docs/screenshots/portaria-confirmar.png" alt="Confirmação de presença na portaria" width="230"><br><sub><b>Portaria</b><br>confirmação com um toque</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/config.png" alt="Aba de configuração" width="230"><br><sub><b>Configuração</b><br>evento e campos a coletar</sub></td>
    <td align="center"><img src="docs/screenshots/lista-escuro.png" alt="Lista no modo escuro" width="230"><br><sub><b>Modo escuro</b><br>automático ou manual</sub></td>
    <td align="center"><img src="docs/screenshots/acesso-negado.png" alt="Acesso negado: QR Code já utilizado" width="230"><br><sub><b>QR Code já usado</b><br>acesso negado com nome e horário</sub></td>
  </tr>
</table>

<p align="center"><sub>Capturas geradas com dados fictícios. Na tela da portaria, a imagem da câmera é ilustrativa.</sub></p>

## 📥 Baixar e usar (para operadores)

### Opção 1 — APK (Android)

1. Acesse a página de **[Releases](https://github.com/eusougeovani/entraai/releases/latest)**.
2. Baixe o arquivo `EntraAi-vX.Y.Z.apk`.
3. Abra o arquivo no celular. Se o Android pedir, permita a instalação de apps desta fonte.
4. Abra o **EntraAí**, entre com a sua conta Google e permita o uso da câmera.

### Opção 2 — Instalar pelo navegador (PWA)

1. Abra o endereço do app no **Chrome** do celular.
2. Toque em **⋮ → Instalar app** (ou *Adicionar à tela inicial*).

> ⚠️ **Use a mesma conta Google em todos os celulares e computadores do evento.** Os dados ficam no espaço de cada conta; contas diferentes não compartilham o mesmo evento (por enquanto).

> 💡 **Dicas de portaria:** deixe o brilho alto, a tela sempre ligada e o celular conectado à internet. Cadastros e presenças dependem da conexão para sincronizar. Em **Config → Conta** você vê a versão instalada.

## 🛠️ Para desenvolvedores

### Estrutura

```
public/                         # o site (é o que vai para a Vercel)
├─ index.html  style.css  app.js  sw.js  manifest.webmanifest
├─ config.example.js            # modelo de configuração (copie para config.js)
├─ .well-known/assetlinks.json  # usado pela TWA/APK
└─ logo.svg, *.png              # logo e ícones
docs/                           # imagens do README, notas e guia de Release
scripts/gerar-config.mjs        # gera o config.js na Vercel
firestore.rules                 # regras do Firestore
vercel.json                     # build e cabeçalhos
.github/workflows/release.yml   # cria a Release a cada tag
```

Sem build e sem dependências para instalar: HTML + CSS + JavaScript puro. Bibliotecas via CDN: [Firebase v11](https://firebase.google.com/docs/web/setup), [html5-qrcode](https://github.com/mebjas/html5-qrcode) e [qrcodejs](https://github.com/davidshimjs/qrcodejs).

### 1. Configurar o Firebase

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/).
2. **Authentication → Sign-in method:** ative **Google**.
3. **Authentication → Settings → Authorized domains:** adicione o domínio onde o app ficará (ex.: `seu-app.vercel.app`).
4. **Firestore Database:** crie o banco em modo produção.
5. **Project settings → Your apps → Web:** registre o app e copie o `firebaseConfig`.
6. Copie `public/config.example.js` para `public/config.js` e cole o `firebaseConfig`. O `config.js` fica fora do Git.

### 2. Regras do Firestore

Publique o conteúdo de [`firestore.rules`](firestore.rules) em **Firestore → Rules**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Cada conta Google acessa SOMENTE o próprio espaço: usuarios/{uid}/...
    match /usuarios/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    // Todo o resto é negado por padrão.
  }
}
```

> ⚠️ As regras são a proteção real: sem elas, qualquer pessoa autenticada poderia ler os dados de outras contas.

### 3. Publicar na Vercel

1. Importe o repositório na [Vercel](https://vercel.com/). O `vercel.json` já define o build e a pasta `public`.
2. Em **Settings → Environment Variables**, crie `FIREBASE_CONFIG` (tipo *Config*) com o `firebaseConfig`. Aceita JSON ou o objeto copiado do Console do Firebase.
3. Faça o deploy (ou **Redeploy**, se a variável foi criada depois). O HTTPS é obrigatório para a câmera e o login.

Para testar localmente (a câmera e o login funcionam em `localhost`):

```bash
cp public/config.example.js public/config.js   # preencha o arquivo
npx serve public
```

### 4. Gerar o APK e publicar a Release

O caminho mais confiável é uma **TWA (Trusted Web Activity)**, que roda no Chrome e mantém câmera e login Google funcionando. Use o [PWABuilder](https://www.pwabuilder.com/) e siga **[docs/PUBLICAR-RELEASE.md](docs/PUBLICAR-RELEASE.md)**, que cobre assinatura, `assetlinks.json`, tag e Release.

> ⚠️ Evite empacotar em WebView simples: o Google bloqueia login OAuth nesse ambiente.

### Modelo de dados (Firestore)

| Caminho | Conteúdo |
| --- | --- |
| `usuarios/{uid}/participantes/{codigo}` | `ordem`, `nome`, `sobrenome`, `nomeCompleto`, `tipo`, `codigo`, `presente`, `horarioCheckin`, `dados` (campos extras) |
| `usuarios/{uid}/config/evento` | `nome` e `empresa` |
| `usuarios/{uid}/config/campos` | `ativos` e `personalizados` (campos a coletar) |
| `usuarios/{uid}/config/contador` | `n`, último número de ordem usado |

O ID do documento do participante é o próprio código do QR Code. O número de ordem e a confirmação de presença usam **transações**: dois celulares não geram o mesmo número nem confirmam o mesmo QR ao mesmo tempo.

### Solução de problemas

| Sintoma | Causa provável e solução |
| --- | --- |
| Deploy **Failed** na Vercel | Falta a variável `FIREBASE_CONFIG`. Crie-a e faça **Redeploy**. O log do build diz o que falta. |
| `permission-denied` | Regras novas não publicadas, ou app antigo em cache. Publique o `firestore.rules`, limpe os dados do site e reabra. |
| O app não atualiza | Confira a versão em **Config → Conta**. Se estiver antiga, verifique o deploy e limpe o cache do site. |
| Câmera não abre | Precisa de HTTPS e da permissão de câmera para o site/app. |
| Login Google falha no APK | Use TWA (PWABuilder), não WebView simples. |

## 🔒 Segurança e privacidade

- Cada conta acessa só o próprio espaço de dados, garantido pelas regras do Firestore.
- O QR Code leva apenas um código aleatório. CPF, WhatsApp e demais dados ficam só no cadastro, nunca no QR nem na imagem da credencial.
- CPF e telefone são **dados pessoais (LGPD)**: colete só o necessário. O backup CSV/JSON inclui esses campos, então guarde-o com cuidado e apague quando não precisar mais.
- O `firebaseConfig` do app web não é segredo, mas fica fora do Git (`config.js`). Nunca publique a chave de assinatura do APK (`.keystore`); o `.gitignore` já a bloqueia.
- Como qualquer conta Google pode entrar, acompanhe o uso nas cotas do Firebase.

## 🗺️ Próximos passos

- [ ] Equipe: várias contas Google no mesmo evento
- [ ] Impressão de credenciais em lote
- [ ] Importação de lista de convidados (CSV)

Veja o histórico de mudanças no [CHANGELOG](CHANGELOG.md).

## 📄 Licença

Distribuído sob a licença **MIT**. Veja o arquivo [LICENSE](LICENSE).

---

<p align="center">Feito por <b>Geovani Santos</b> · Se o EntraAí ajudou no seu evento, deixe uma ⭐ no repositório.</p>
