// Gera public/config.js a partir de variáveis de ambiente (usado no build da Vercel).
//   FIREBASE_CONFIG    = JSON do firebaseConfig (uma linha)
import { writeFileSync, existsSync } from "node:fs";
const destino = new URL("../public/config.js", import.meta.url);
const { FIREBASE_CONFIG: cfg } = process.env;
if (!cfg) {
    if (existsSync(destino)) { console.log("config.js já existe; mantendo."); process.exit(0); }
    console.error("Defina FIREBASE_CONFIG ou crie public/config.js a partir de config.example.js.");
    process.exit(1);
}
// Aceita JSON ou o objeto copiado do Console do Firebase (chaves sem aspas, aspas simples, "const firebaseConfig = {...};")
function lerConfig(txt) {
    const obj = txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1);
    try { return JSON.parse(obj); }
    catch { return Function(`"use strict"; return (${obj});`)(); }
}
let config;
try { config = lerConfig(cfg); } catch (e) { console.error("FIREBASE_CONFIG inválido:", e.message); process.exit(1); }
if (!config?.apiKey || !config?.projectId) { console.error("FIREBASE_CONFIG precisa ter ao menos apiKey e projectId."); process.exit(1); }
writeFileSync(destino, `export const firebaseConfig = ${JSON.stringify(config, null, 2)};\n`);
console.log("config.js gerado.");