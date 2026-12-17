# Publicar e atualizar o EntraAí (tudo pelo site, sem terminal)

## 0. Resumo importante

- **O APK abre o site publicado na Vercel.** Quando você muda o código (telas, botões, regras de negócio) e a Vercel faz o deploy, **o app de todo mundo atualiza sozinho**. Não precisa gerar um APK novo.
- **Só gere um APK novo** se mudar algo do próprio pacote Android: nome do app, ícone, cores do manifesto ou endereço do site. Ou se quiser publicar uma nova versão para as pessoas baixarem.
- A **chave de assinatura** é o que prova que o APK é seu. Sem ela, você não consegue atualizar o app instalado. Guarde-a com cuidado (seção 2).

## 0.1 Teste final antes de publicar

Antes de gerar o APK ou criar a Release, confira no site publicado (de preferência no celular):

1. **Versão:** em **Config → Conta** aparece o número esperado.
2. **Regras:** o `firestore.rules` mais recente está publicado no Firebase Console.
3. **Dono:** entre com a sua conta, cadastre uma pessoa com convidado, baixe a credencial e compartilhe no WhatsApp.
4. **Scanner:** leia o QR da credencial, confirme a presença e leia de novo (deve dar "ACESSO NEGADO").
5. **Equipe:** convide uma segunda conta Google como **Validador**, entre com ela e confirme que ela vê a lista e o Scanner, mas **não** vê CPF nem WhatsApp, e que não consegue cadastrar nem excluir.
6. **Remoção:** remova essa conta da equipe e confirme que ela perde o acesso.
7. **Eventos:** crie um evento novo em **Config → Novo evento**, cadastre alguém, arquive o evento e confirme que ele sai da lista (e volta em "Ver arquivados"). Teste também **Excluir evento** com um evento de teste.
8. **Modo escuro, som e instalação:** alterne o tema, use **Testar som** e instale como app.

## 1. O que vem no arquivo do PWABuilder

| Arquivo | Para que serve | O que fazer |
| --- | --- | --- |
| `app-release-signed.apk` | O instalador para Android | Renomeie para `EntraAi-v1.0.0.apk` e anexe à Release |
| `signing.keystore` | A sua **chave de assinatura** | Guarde em 2 lugares. **Nunca** envie ao GitHub |
| `signing-key-info.txt` | Alias, **senhas** e o **SHA-256** da chave | Guarde junto da chave. **Nunca** envie ao GitHub |
| `assetlinks.json` | Liga o site ao app (abre sem a barra do navegador) | Cole o conteúdo no repositório (seção 3) |
| `app-release-bundle.aab` | Formato para a Google Play | Só use se for publicar na Play Store |
| `Readme` | Instruções do PWABuilder | Opcional |

> Os nomes podem variar um pouco conforme a versão do PWABuilder.

## 2. Guardar a chave de assinatura

Cada APK novo precisa ser assinado com **a mesma chave** do primeiro. Se a chave for perdida ou trocada, o Android recusa a atualização por cima do app instalado (só instalando de novo, apagando o antigo), e a Play Store não aceita atualizações.

- Guarde `signing.keystore` e `signing-key-info.txt` em **pelo menos dois lugares** (por exemplo, o HD externo e um pen drive ou nuvem privada). Um HD sozinho pode falhar.
- Não coloque esses arquivos no GitHub, nem em conversas ou e-mails.

## 3. Configurar o assetlinks (uma vez)

1. Abra o `assetlinks.json` que veio do PWABuilder e copie todo o texto.
2. No GitHub, abra o arquivo `public/.well-known/assetlinks.json` do repositório e clique no **lápis** (Edit).
3. Apague o conteúdo (`[]`), cole o texto copiado e clique em **Commit changes**.
4. Quando a Vercel terminar o deploy, abra `https://entraai.vercel.app/.well-known/assetlinks.json` e confira se o texto aparece.

## 4. Preparar a versão (pelo site do GitHub)

Para cada versão nova:
1. Abra `public/app.js`, clique no lápis e atualize a linha `const VERSAO = "..."`.
2. Abra `CHANGELOG.md` e acrescente a nova versão (e o link no fim do arquivo).
3. Abra `docs/RELEASE_NOTES.md` e atualize para a nova versão (nome do APK, destaques e novidades). Esse arquivo vira o texto da Release.
4. Se a aparência mudou, gere prints novos e substitua os arquivos de `docs/screenshots/` (mantenha os nomes) e, se quiser, a imagem `docs/social-preview.png`.
5. Salve cada arquivo com **Commit changes**.

## 5. Criar a Release (pelo site do GitHub)

1. Na página do repositório, clique em **Releases → Create a new release** (ou *Draft a new release*).
2. Em **Choose a tag**, digite `v1.0.0` e clique em **Create new tag: v1.0.0 on publish**. Deixe o alvo em `main`.
3. Em **Release title**, escreva `EntraAí v1.0.0`.
4. Em **Description**, cole o texto de `docs/RELEASE_NOTES.md` (abra o arquivo no GitHub e copie).
5. Arraste o `EntraAi-v1.0.0.apk` para a área de arquivos.
6. Marque **Set as the latest release** e clique em **Publish release**.

Em alguns minutos, o GitHub Actions anexa sozinho o `entraai-web-v1.0.0.zip` (o site completo) à Release. Confira na aba **Actions** se terminou.

## 6. Gerar uma nova versão do APK (quando precisar)

1. No [PWABuilder](https://www.pwabuilder.com/), informe `https://entraai.vercel.app` e escolha o pacote **Android**.
2. Nas opções, mantenha o mesmo **Package ID** do primeiro APK.
3. Aumente a **versão do app** (por exemplo, de `1.0.0` para `1.0.1`) e o **código de versão** (número inteiro: se era 1, use 2). O código precisa ser sempre maior que o anterior, senão o Android não instala por cima.
4. Em **Signing key**, escolha usar uma chave que você já tem (algo como *Existing* ou *Mine*), envie o `signing.keystore` e informe alias e senhas do `signing-key-info.txt`. **Não** deixe o PWABuilder criar uma chave nova.
5. Gere o pacote, renomeie o APK para `EntraAi-vX.Y.Z.apk` e publique uma nova Release (seção 5).
6. Como a chave é a mesma, o `assetlinks.json` não precisa mudar.

## 7. Ajustes do repositório (uma vez)

- **About** (engrenagem ao lado de "About"): descrição curta e *topics*: `pwa`, `qr-code`, `firebase`, `event-management`, `check-in`, `vanilla-js`.
- **Settings → General → Social preview:** envie `docs/social-preview.png`.
- A hospedagem é na Vercel; o repositório não precisa de GitHub Pages.
