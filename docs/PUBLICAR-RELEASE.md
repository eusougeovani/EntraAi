# Publicar uma Release (com APK)

## 1. Gerar e assinar o APK

1. Publique o site na Vercel (HTTPS) e confirme que abre e instala como PWA.
2. Em [PWABuilder](https://www.pwabuilder.com/), informe a URL e gere o pacote **Android**.
3. Guarde a **chave de assinatura (`.keystore`)** e a senha em local seguro, fora do Git. Sem ela, não dá para atualizar o app depois.
4. Copie o **SHA-256 da chave** informado pelo PWABuilder para `public/.well-known/assetlinks.json` (o PWABuilder entrega o arquivo pronto) e publique de novo. Sem isso, o app abre com a barra do navegador.
5. Instale o APK em um celular e teste: login Google, cadastro, câmera e leitura.
6. Renomeie para `EntraAi-vX.Y.Z.apk`.

## 2. Preparar a versão

1. Atualize `VERSAO` em `public/app.js`.
2. Acrescente a versão ao `CHANGELOG.md` (e o link no fim do arquivo).
3. Reescreva `docs/RELEASE_NOTES.md` para a nova versão (nome do APK, destaques e novidades). Esse arquivo vira o texto da Release.
4. Faça o commit e envie ao GitHub.

## 3. Criar a tag e a Release

```bash
git tag v1.0.0
git push origin v1.0.0
```

O GitHub Actions cria uma **Release em rascunho** com o texto de `docs/RELEASE_NOTES.md`, as notas automáticas e o site em `.zip`.

## 4. Anexar o APK e publicar

1. No GitHub: **Releases → rascunho → Edit**.
2. Arraste o `EntraAi-vX.Y.Z.apk` para a área de arquivos.
3. Gere o checksum (`sha256sum EntraAi-v1.0.0.apk`) e cole no lugar de `(cole aqui o resultado de sha256sum)`.
4. Marque **Set as the latest release** e clique em **Publish release**.

## 5. Ajustes do repositório (uma vez)

- **About:** descrição curta e *topics*: `pwa`, `qr-code`, `firebase`, `event-management`, `check-in`, `vanilla-js`.
- **Settings → Social preview:** envie `docs/social-preview.png`.
- A hospedagem é na Vercel; o repositório não precisa de GitHub Pages.
