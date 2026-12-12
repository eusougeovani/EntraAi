# Publicar uma Release (com APK)

## 1. Gerar e assinar o APK

1. Publique o site na Vercel (HTTPS) e confirme que abre e instala como PWA.
2. Em [PWABuilder](https://www.pwabuilder.com/), informe a URL e gere o pacote **Android**.
3. Guarde a **chave de assinatura (.keystore)** e a senha em local seguro (fora do Git). Sem ela, não dá para atualizar o app depois.
4. Copie o **SHA-256 da chave** informado pelo PWABuilder para `public/.well-known/assetlinks.json` (o PWABuilder entrega o arquivo pronto) e publique de novo na Vercel. Sem isso, o app abre com a barra do navegador.
5. Instale o APK em um celular e teste: login Google, cadastro, câmera e leitura.
6. Renomeie para `EntraAi-vX.Y.Z.apk`.

## 2. Criar a tag e a Release

```bash
git tag v1.0.0
git push origin v1.0.0
```

O GitHub Actions cria uma **Release em rascunho** com o site em `.zip` e as notas automáticas.

## 3. Anexar o APK e publicar

1. No GitHub: **Releases → rascunho → Edit**.
2. Arraste o `EntraAi-vX.Y.Z.apk` para a área de arquivos.
3. Cole o checksum nas notas (gere com `sha256sum EntraAi-v1.0.0.apk`).
4. Marque **Set as the latest release** e clique em **Publish release**.

Modelo das notas:

```markdown
## EntraAí vX.Y.Z
### Baixar
- 📱 **Android:** `EntraAi-vX.Y.Z.apk` (abra no celular e permita a instalação)
- 🌐 **Site (PWA):** abra o endereço do app no Chrome e toque em "Instalar app"
### Novidades
- ...
SHA-256 do APK: `...`
```

## 4. Ajustes do repositório (uma vez)

- **About:** descrição curta e *topics*: `pwa`, `qr-code`, `firebase`, `event-management`, `check-in`, `vanilla-js`.
- **Settings → Social preview:** envie `docs/social-preview.png`.
- **Settings → Pages / Vercel:** o repositório não precisa de GitHub Pages; a hospedagem é na Vercel.
