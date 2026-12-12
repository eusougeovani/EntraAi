// Gera public/config.js a partir de variáveis de ambiente (usado no build da Vercel).
//   FIREBASE_CONFIG    = JSON do firebaseConfig (uma linha)
//   EMAILS_AUTORIZADOS = e-mails separados por vírgula
import { writeFileSync, existsSync } from "node:fs";
const destino = new URL("../public/config.js", import.meta.url);
const { FIREBASE_CONFIG: cfg, EMAILS_AUTORIZADOS: emails } = process.env;
if (!cfg || !emails) {
    if (existsSync(destino)) { console.log("config.js já existe; mantendo."); process.exit(0); }
    console.error("Defina FIREBASE_CONFIG e EMAILS_AUTORIZADOS, ou crie public/config.js a partir de config.example.js.");
    process.exit(1);
}
const lista = emails.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
writeFileSync(destino, `export const firebaseConfig = ${JSON.stringify(JSON.parse(cfg), null, 2)};\nexport const EMAILS_AUTORIZADOS = ${JSON.stringify(lista)};\n`);
console.log("config.js gerado.");