/* =====================================================================
   CREDENCIAMENTO DE EVENTOS — app.js (Vanilla JS ES6 modular + Firebase v11)
   ===================================================================== */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, onAuthStateChanged, signOut
}
  from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, getDocs, writeBatch, collection, onSnapshot, runTransaction }
  from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

/* ====== CONFIGURAÇÃO (PREENCHA AQUI) ====== */
const firebaseConfig = {
  apiKey: "AIzaSyA5K1HHDiSK4LvJv3kZHKDg0DfKooD-zHc",
  authDomain: "entraai-app.firebaseapp.com",
  projectId: "entraai-app",
  storageBucket: "entraai-app.firebasestorage.app",
  messagingSenderId: "27167543559",
  appId: "1:27167543559:web:1b0d400acacc8f41edf5a2",
  measurementId: "G-2JK92JP3YH"
};
const EMAILS_AUTORIZADOS = ["adm.geovanisantos@gmail.com", "nayralice.cl@gmail.com"];
/* ========================================== */

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

/* ---------- Utilitários ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtOrdem = (n) => "#" + String(n).padStart(3, "0");
const fmtHora = (iso) => iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

function toast(msg, erro = false) {
  const t = $("#toast");
  t.textContent = msg; t.className = erro ? "erro" : ""; t.hidden = false;
  clearTimeout(toast.id); toast.id = setTimeout(() => (t.hidden = true), 3500);
}

// Token único de 12 caracteres (sem caracteres ambíguos), usado como ID do documento
function gerarToken() {
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map((b) => alfabeto[b % alfabeto.length]).join("");
}

function baixarBlob(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Estado ---------- */
let participantes = [];
let eventoNome = "";
let filtro = "todos";
let unsubs = [];

/* =====================================================================
   AUTENTICAÇÃO
   ===================================================================== */
let mensagemLogin = "";
const mostrarMsgLogin = (m) => { mensagemLogin = m; $("#msg-login").textContent = m; };

$("#btn-login").onclick = async () => {
  mostrarMsgLogin("");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    // Fallback para ambientes onde popup não funciona (WebView, bloqueadores)
    if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment", "auth/web-storage-unsupported"].includes(e.code)) {
      try { await signInWithRedirect(auth, provider); } catch (e2) { mostrarMsgLogin("Falha no login: " + e2.code); }
    } else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
      mostrarMsgLogin("Falha no login: " + e.code + ". Se estiver em app/WebView, abra pelo navegador (Chrome).");
    }
  }
};
getRedirectResult(auth).catch((e) => mostrarMsgLogin("Falha no login: " + e.code));

onAuthStateChanged(auth, async (user) => {
  if (!user) { pararTudo(); $("#app").hidden = true; $("#tela-login").hidden = false; return; }
  const email = (user.email || "").toLowerCase();
  if (!EMAILS_AUTORIZADOS.map((e) => e.toLowerCase()).includes(email)) {
    await signOut(auth); // bloqueia imediatamente
    mostrarMsgLogin("Acesso não autorizado para este e-mail");
    return;
  }
  mostrarMsgLogin("");
  $("#tela-login").hidden = true; $("#app").hidden = false;
  $("#email-logado").textContent = user.email;
  iniciarSincronizacao();
});

$("#btn-sair").onclick = () => signOut(auth);

function pararTudo() { unsubs.forEach((u) => u()); unsubs = []; pararCamera(); }

/* =====================================================================
   SINCRONIZAÇÃO EM TEMPO REAL
   ===================================================================== */
function iniciarSincronizacao() {
  pararTudo();
  const erro = (e) => toast("Erro de sincronização: " + e.code, true);
  unsubs.push(onSnapshot(collection(db, "participantes"), (snap) => {
    participantes = snap.docs.map((d) => d.data());
    renderLista(); renderContador();
  }, erro));
  unsubs.push(onSnapshot(doc(db, "config", "evento"), (s) => {
    eventoNome = s.exists() ? s.data().nome || "" : "";
    if (document.activeElement !== $("#evento")) $("#evento").value = eventoNome;
  }, erro));
}

$("#evento").addEventListener("change", async (e) => {
  eventoNome = e.target.value.trim();
  try { await setDoc(doc(db, "config", "evento"), { nome: eventoNome }, { merge: true }); toast("Nome do evento salvo"); }
  catch (err) { toast("Não foi possível salvar: " + err.code, true); }
});

function renderContador() {
  const pres = participantes.filter((p) => p.presente).length;
  $("#contador").textContent = `Presentes: ${pres} / Total: ${participantes.length}`;
}

/* =====================================================================
   ABAS
   ===================================================================== */
$$(".abas button").forEach((b) => (b.onclick = () => {
  $$(".abas button").forEach((x) => x.classList.toggle("ativa", x === b));
  $$(".aba").forEach((s) => (s.hidden = s.id !== "aba-" + b.dataset.aba));
  if (b.dataset.aba === "leitor") ligarCamera(); else pararCamera();
}));

/* =====================================================================
   ABA 1 — CADASTRO + CREDENCIAL PNG
   ===================================================================== */
$("#btn-add-conv").onclick = () => {
  const d = document.createElement("div");
  d.className = "conv";
  d.innerHTML = `<input placeholder="Nome"><input placeholder="Sobrenome"><button type="button" aria-label="Remover">✕</button>`;
  d.querySelector("button").onclick = () => d.remove();
  $("#convidados").appendChild(d);
};

// Gera o QR (canvas) em alta resolução com qrcodejs
function gerarQR(texto) {
  return new Promise((res) => {
    const box = document.createElement("div");
    new QRCode(box, { text: texto, width: 512, height: 512, correctLevel: QRCode.CorrectLevel.H });
    setTimeout(() => res(box.querySelector("canvas") || box.querySelector("img")), 60);
  });
}

// Reduz a fonte até o texto caber na largura
function ajustarTexto(ctx, texto, maxW, tam, peso = "bold") {
  do { ctx.font = `${peso} ${tam}px Arial, sans-serif`; tam -= 2; } while (ctx.measureText(texto).width > maxW && tam > 18);
}

// Desenha o cartão/convite (PNG)
async function desenharCartao(p) {
  const W = 800, H = 1100;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  x.strokeStyle = "#0b5d46"; x.lineWidth = 12; x.strokeRect(6, 6, W - 12, H - 12);
  x.fillStyle = "#0b5d46"; x.fillRect(0, 0, W, 190);
  x.textAlign = "center"; x.textBaseline = "middle";

  x.fillStyle = "#fff"; ajustarTexto(x, eventoNome || "Evento", W - 80, 60);
  x.fillText(eventoNome || "Evento", W / 2, 95);

  x.fillStyle = "#111827"; x.font = "bold 130px Arial, sans-serif";
  x.fillText(fmtOrdem(p.ordem), W / 2, 300);

  ajustarTexto(x, p.nomeCompleto, W - 80, 64);
  x.fillText(p.nomeCompleto, W / 2, 410);

  x.fillStyle = "#546e7a"; ajustarTexto(x, p.tipo, W - 80, 34, "normal");
  x.fillText(p.tipo, W / 2, 470);

  const qr = await gerarQR(p.codigo);
  x.drawImage(qr, 144, 520, 512, 512);

  x.fillStyle = "#455a64"; x.font = "28px Arial, sans-serif";
  x.fillText("Apresente este QR Code na entrada", W / 2, 1062);
  return c;
}

async function baixarCredencial(p) {
  const c = await desenharCartao(p);
  const nome = `${fmtOrdem(p.ordem)}-${p.nomeCompleto}`.replace(/[^\w\-]+/g, "_") + ".png";
  c.toBlob((b) => baixarBlob(b, nome), "image/png");
}

$("#form-cadastro").addEventListener("submit", async (e) => {
  e.preventDefault();
  const tn = $("#titular-nome").value.trim(), ts = $("#titular-sobrenome").value.trim();
  if (!tn || !ts) return toast("Informe nome e sobrenome do titular", true);
  const pessoas = [{ nome: tn, sobrenome: ts, tipo: "Titular" }];
  for (const row of $$("#convidados .conv")) {
    const [n, s] = [...row.querySelectorAll("input")].map((i) => i.value.trim());
    if (!n && !s) continue;
    if (!n || !s) return toast("Preencha nome e sobrenome de todos os convidados", true);
    pessoas.push({ nome: n, sobrenome: s, tipo: `Convidado de ${tn} ${ts}` });
  }
  const btn = e.submitter; btn.disabled = true;
  try {
    // Transação: reserva números sequenciais sem risco de duplicar entre dispositivos
    const criados = await runTransaction(db, async (tx) => {
      const cRef = doc(db, "config", "contador");
      const cs = await tx.get(cRef);
      let n = cs.exists() ? cs.data().n : 0;
      const saida = [];
      for (const p of pessoas) {
        n++;
        const codigo = gerarToken();
        const reg = {
          ordem: n, nome: p.nome, sobrenome: p.sobrenome, nomeCompleto: `${p.nome} ${p.sobrenome}`,
          tipo: p.tipo, codigo, presente: false, horarioCheckin: null
        };
        tx.set(doc(db, "participantes", codigo), reg); // ID do documento = código
        saida.push(reg);
      }
      tx.set(cRef, { n });
      return saida;
    });
    await mostrarResultado(criados);
    e.target.reset(); $("#convidados").innerHTML = "";
    toast("Cadastro realizado!");
  } catch (err) { toast("Erro ao cadastrar: " + (err.code || err.message), true); }
  btn.disabled = false;
});

async function mostrarResultado(lista) {
  const box = $("#resultado"); box.innerHTML = "<h2>Credenciais geradas</h2>";
  if (lista.length > 1) {
    const b = document.createElement("button");
    b.className = "btn azul grande"; b.textContent = "Baixar todos (PNG)";
    b.onclick = async () => { for (const p of lista) { await baixarCredencial(p); await new Promise((r) => setTimeout(r, 500)); } };
    box.appendChild(b);
  }
  for (const p of lista) {
    const card = document.createElement("div"); card.className = "cartao";
    card.appendChild(await desenharCartao(p));
    const b = document.createElement("button");
    b.className = "btn azul"; b.textContent = `Baixar PNG ${fmtOrdem(p.ordem)}`;
    b.onclick = () => baixarCredencial(p);
    card.appendChild(document.createElement("br")); card.appendChild(b);
    box.appendChild(card);
  }
}

/* =====================================================================
   ABA 2 — LISTA (A–Z)
   ===================================================================== */
$("#busca").oninput = renderLista;
$$("[data-filtro]").forEach((b) => (b.onclick = () => {
  filtro = b.dataset.filtro;
  $$("[data-filtro]").forEach((x) => x.classList.toggle("ativa", x === b));
  renderLista();
}));

function renderLista() {
  const q = $("#busca").value.trim().toLowerCase().replace(/^#/, "");
  const itens = participantes
    .filter((p) => filtro === "todos" || (filtro === "presentes" ? p.presente : !p.presente))
    .filter((p) => !q || p.nomeCompleto.toLowerCase().includes(q) || String(p.ordem).padStart(3, "0").includes(q) || String(p.ordem) === q)
    .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR", { sensitivity: "base" }));
  $("#lista").innerHTML = itens.map((p) => `
    <li class="item ${p.presente ? "presente" : "ausente"}">
      <div><b class="nome">${esc(p.nomeCompleto)}</b>
        <small>${fmtOrdem(p.ordem)} · ${esc(p.tipo)}${p.presente ? " · ✔ Presente às " + fmtHora(p.horarioCheckin) : ""}</small></div>
      <div class="acoes"><button data-dl="${esc(p.codigo)}">PNG</button><button class="excluir" data-del="${esc(p.codigo)}">Excluir</button></div>
    </li>`).join("") || "<p class='dica'>Nenhum participante encontrado.</p>";
}

$("#lista").onclick = (e) => {
  const { dl, del } = e.target.dataset;
  const p = participantes.find((x) => x.codigo === (dl || del));
  if (!p) return;
  if (dl) baixarCredencial(p); else pedirExclusao(p);
};

/* ---------- Exclusão de cadastros ---------- */
const fecharModal = () => ($("#modal").hidden = true);

// Exclui UM cadastro (o QR Code dele deixa de funcionar; a numeração dos demais não muda)
function pedirExclusao(p) {
  abrirModal("negado", `<h2>Excluir cadastro?</h2>
    <p><b>${fmtOrdem(p.ordem)} · ${esc(p.nomeCompleto)}</b></p>
    <p>O QR Code desta pessoa deixará de funcionar. Esta ação não pode ser desfeita.</p>`, [
    ["Sim, excluir", "vermelho", async () => {
      try { await deleteDoc(doc(db, "participantes", p.codigo)); toast("Cadastro excluído"); }
      catch (e) { toast("Erro ao excluir: " + (e.code || e.message), true); }
      fecharModal();
    }],
    ["Cancelar", "cinza", fecharModal]
  ]);
}

// Exclui TODOS os cadastros e reinicia a numeração em #001 (exige digitar EXCLUIR)
function pedirExclusaoTotal() {
  if (!participantes.length) return toast("Não há cadastros para excluir", true);
  abrirModal("negado", `<h2>Excluir TODOS os cadastros?</h2>
    <p>Serão apagados <b>${participantes.length}</b> cadastros e a numeração voltará para #001.
    Esta ação não pode ser desfeita. Baixe o backup antes.</p>
    <input id="confirma-txt" placeholder="Digite EXCLUIR para confirmar" autocomplete="off">`, [
    ["Excluir tudo", "vermelho", async () => {
      if ($("#confirma-txt").value.trim().toUpperCase() !== "EXCLUIR") return toast("Digite EXCLUIR para confirmar", true);
      try {
        const docs = (await getDocs(collection(db, "participantes"))).docs;
        for (let i = 0; i < docs.length; i += 400) {           // lotes de até 400 (limite do Firestore: 500)
          const lote = writeBatch(db);
          docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
          await lote.commit();
        }
        await setDoc(doc(db, "config", "contador"), { n: 0 });
        toast("Todos os cadastros foram excluídos");
      } catch (e) { toast("Erro ao excluir: " + (e.code || e.message), true); }
      fecharModal();
    }],
    ["Cancelar", "cinza", fecharModal]
  ]);
}
$("#btn-excluir-todos").onclick = pedirExclusaoTotal;

// Backups
$("#btn-json").onclick = () => baixarBlob(
  new Blob([JSON.stringify(participantes, null, 2)], { type: "application/json" }), "participantes.json");
$("#btn-csv").onclick = () => {
  const cab = ["ordem", "nomeCompleto", "tipo", "codigo", "presente", "horarioCheckin"];
  const linhas = [...participantes].sort((a, b) => a.ordem - b.ordem)
    .map((p) => cab.map((k) => `"${String(p[k] ?? "").replace(/"/g, '""')}"`).join(";"));
  baixarBlob(new Blob(["\ufeff" + cab.join(";") + "\n" + linhas.join("\n")], { type: "text/csv;charset=utf-8" }), "participantes.csv");
};

/* =====================================================================
   ABA 3 — LEITOR DE QR CODE (PORTARIA)
   ===================================================================== */
let scanner = null, camLigada = false, processando = false;

async function ligarCamera() {
  if (camLigada) return;
  if (!scanner) scanner = new Html5Qrcode("leitor");
  try {
    await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } }, aoLer, () => { });
    camLigada = true; processando = false;
    $("#status-camera").textContent = "📷 Câmera ativa — aponte para o QR Code.";
  } catch (e) {
    $("#status-camera").textContent = "Não foi possível abrir a câmera. Verifique a permissão e se o site está em HTTPS.";
  }
}
async function pararCamera() {
  if (scanner && camLigada) { try { await scanner.stop(); } catch (_) { } camLigada = false; }
  $("#status-camera").textContent = "Câmera desligada.";
}
$("#btn-camera").onclick = ligarCamera;

function aoLer(texto) {
  if (processando) return;
  processando = true;           // evita leituras duplicadas
  try { scanner.pause(true); } catch (_) { }
  validar(texto);
}
function liberarLeitor() {
  $("#modal").hidden = true;
  try { if (camLigada) scanner.resume(); } catch (_) { }
  processando = false;
}

$("#btn-manual").onclick = () => {
  const v = $("#manual").value.trim();
  if (!v || processando) return;
  processando = true; try { scanner?.pause(true); } catch (_) { }
  $("#manual").value = ""; validar(v);
};

// Busca por "#001"/"1" (nº de ordem) ou pelo código do QR
async function buscar(entrada) {
  entrada = entrada.trim();
  const m = entrada.match(/^#?(\d{1,6})$/);
  if (m) return participantes.find((p) => p.ordem === Number(m[1])) || null;
  try { const s = await getDoc(doc(db, "participantes", entrada)); return s.exists() ? s.data() : null; }
  catch (_) { return null; }
}

function abrirModal(classe, html, botoes) {
  const caixa = $("#modal-caixa"); caixa.className = classe; caixa.innerHTML = html;
  botoes.forEach(([txt, cls, fn]) => {
    const b = document.createElement("button");
    b.className = "btn " + cls; b.textContent = txt; b.onclick = fn; caixa.appendChild(b);
  });
  $("#modal").hidden = false;
  if (navigator.vibrate) navigator.vibrate(classe === "negado" ? [200, 100, 200] : 80);
}

const negado = (titulo, corpo) =>
  abrirModal("negado", `<h2>${titulo}</h2><p>${corpo}</p>`, [["Ler próximo", "vermelho", liberarLeitor]]);

async function validar(entrada) {
  const p = await buscar(entrada);
  if (!p) return negado("QR Code inválido ou não encontrado", "Confira o código ou use a validação manual.");
  if (p.presente) return negado("ACESSO NEGADO", `Este QR Code já foi utilizado por <b>${esc(p.nomeCompleto)}</b> às <b>${fmtHora(p.horarioCheckin)}</b>.`);
  abrirModal("", `<div class="ordem">${fmtOrdem(p.ordem)}</div><div class="pessoa">${esc(p.nomeCompleto)}</div>
      <p>Deseja marcar presença para este participante?</p>`, [
    ["Sim, marcar presença", "verde", () => confirmar(p.codigo)],
    ["Não / Cancelar", "cinza", liberarLeitor]
  ]);
}

async function confirmar(codigo) {
  try {
    // Transação garante que dois celulares não confirmem o mesmo QR ao mesmo tempo
    const r = await runTransaction(db, async (tx) => {
      const ref = doc(db, "participantes", codigo);
      const s = await tx.get(ref);
      if (!s.exists()) return { invalido: true };
      if (s.data().presente) return { ja: s.data() };
      tx.update(ref, { presente: true, horarioCheckin: new Date().toISOString() });
      return { ok: true };
    });
    if (r.invalido) return negado("QR Code inválido ou não encontrado", "");
    if (r.ja) return negado("ACESSO NEGADO", `Este QR Code já foi utilizado por <b>${esc(r.ja.nomeCompleto)}</b> às <b>${fmtHora(r.ja.horarioCheckin)}</b>.`);
    toast("✔ Presença confirmada!");
    liberarLeitor();
  } catch (err) { toast("Erro ao confirmar: " + (err.code || err.message), true); }
}

/* =====================================================================
   PWA — registro do Service Worker (sw.js)
   ===================================================================== */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
}