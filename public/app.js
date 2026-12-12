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

/* ====== CONFIGURAÇÃO ======
   Preenchida em config.js (copie de config.example.js). Veja o README. */
import { firebaseConfig } from "./config.js";
/* =========================== */

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Cada conta Google tem o seu próprio espaço de dados: usuarios/{uid}/...
// (as regras do Firestore garantem que ninguém lê ou altera o espaço de outra conta)
let uid = null;
const colP = () => collection(db, "usuarios", uid, "participantes");
const refP = (codigo) => doc(db, "usuarios", uid, "participantes", codigo);
const refCfg = (nome) => doc(db, "usuarios", uid, "config", nome);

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
let eventoNome = "", empresaNome = "";
let camposCfg = { ativos: [], personalizados: [] };   // configuração salva
let rascunho = { ativos: [], personalizados: [] };   // edição na aba Config (antes de salvar)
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
  if (!user) { uid = null; pararTudo(); $("#app").hidden = true; $("#tela-login").hidden = false; return; }
  uid = user.uid;
  mostrarMsgLogin("");
  $("#tela-login").hidden = true; $("#app").hidden = false;
  $("#email-logado").textContent = user.email;
  $("#cfg-conta").textContent = user.displayName ? `${user.displayName} · ${user.email}` : user.email;
  iniciarSincronizacao();
});

$("#btn-sair").onclick = $("#cfg-sair").onclick = () => signOut(auth);

function pararTudo() { unsubs.forEach((u) => u()); unsubs = []; pararCamera(); }

/* =====================================================================
   SINCRONIZAÇÃO EM TEMPO REAL
   ===================================================================== */
function iniciarSincronizacao() {
  pararTudo();
  const erro = (e) => toast(e.code === "permission-denied"
    ? "Sem permissão no Firestore: publique as regras novas (firestore.rules) e atualize o app."
    : "Erro de sincronização: " + e.code, true);
  unsubs.push(onSnapshot(colP(), (snap) => {
    participantes = snap.docs.map((d) => d.data());
    renderLista(); renderContador();
  }, erro));
  unsubs.push(onSnapshot(refCfg("evento"), (s) => {
    const d = s.exists() ? s.data() : {};
    eventoNome = d.nome || ""; empresaNome = d.empresa || "";
    $("#evento").value = eventoNome;
    if (document.activeElement !== $("#cfg-evento")) $("#cfg-evento").value = eventoNome;
    if (document.activeElement !== $("#cfg-empresa")) $("#cfg-empresa").value = empresaNome;
  }, erro));
  unsubs.push(onSnapshot(refCfg("campos"), (s) => {
    const d = s.exists() ? s.data() : {};
    camposCfg = { ativos: d.ativos || [], personalizados: d.personalizados || [] };
    rascunho = JSON.parse(JSON.stringify(camposCfg));
    renderCfgCampos(); renderExtras(); renderLista();   // a lista usa os nomes dos campos
  }, erro));
}

/* =====================================================================
   ABA CONFIG — evento, empresa e campos a coletar
   ===================================================================== */
const CAMPOS_PADRAO = [
  { id: "whatsapp", label: "WhatsApp", tipo: "tel" },
  { id: "email", label: "E-mail", tipo: "email" },
  { id: "cpf", label: "CPF", tipo: "text" },
  { id: "cargo", label: "Cargo / função", tipo: "text" },
  { id: "setor", label: "Empresa / setor", tipo: "text" },
  { id: "obs", label: "Observações", tipo: "text" }
];
const camposAtivos = () => [
  ...CAMPOS_PADRAO.filter((c) => camposCfg.ativos.includes(c.id)),
  ...camposCfg.personalizados.map((c) => ({ id: c.id, label: c.label, tipo: "text" }))
];
const rotuloCampo = (id) => CAMPOS_PADRAO.find((c) => c.id === id)?.label
  || camposCfg.personalizados.find((c) => c.id === id)?.label || id;

function renderCfgCampos() {
  $("#cfg-campos").innerHTML =
    CAMPOS_PADRAO.map((c) => `<label class="sw"><span>${c.label}</span>
      <input type="checkbox" data-cp="${c.id}" ${rascunho.ativos.includes(c.id) ? "checked" : ""}></label>`).join("") +
    rascunho.personalizados.map((c) => `<div class="sw"><span>${esc(c.label)}</span>
      <button type="button" class="rm-campo" data-rm="${c.id}" aria-label="Remover">✕</button></div>`).join("");
}
$("#cfg-campos").addEventListener("change", (e) => {
  const id = e.target.dataset.cp; if (!id) return;
  rascunho.ativos = e.target.checked ? [...new Set([...rascunho.ativos, id])] : rascunho.ativos.filter((x) => x !== id);
});
$("#cfg-campos").addEventListener("click", (e) => {
  const id = e.target.dataset.rm; if (!id) return;
  rascunho.personalizados = rascunho.personalizados.filter((c) => c.id !== id); renderCfgCampos();
});
$("#cfg-add").onclick = () => {
  const label = $("#cfg-novo").value.trim().slice(0, 30);
  if (!label) return;
  if (rascunho.personalizados.length >= 5) return toast("Máximo de 5 campos personalizados", true);
  rascunho.personalizados.push({ id: "x" + Date.now().toString(36), label });
  $("#cfg-novo").value = ""; renderCfgCampos();
};
$("#cfg-salvar").onclick = async () => {
  const nome = $("#cfg-evento").value.trim(), empresa = $("#cfg-empresa").value.trim();
  try {
    await setDoc(refCfg("evento"), { nome, empresa }, { merge: true });
    await setDoc(refCfg("campos"), { ativos: rascunho.ativos, personalizados: rascunho.personalizados });
    toast("Configurações salvas");
  } catch (err) { toast("Não foi possível salvar: " + (err.code || err.message), true); }
};
$("#evento").addEventListener("click", () => $('[data-aba="config"]').click());  // toque no título abre a Config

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
  d.innerHTML = `<input placeholder="Nome"><input placeholder="Sobrenome"><button type="button" aria-label="Remover">✕</button><div class="conv-extra"></div>`;
  d.querySelector("button").onclick = () => d.remove();
  $("#convidados").appendChild(d);
  preencherExtras(d.querySelector(".conv-extra"));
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

// ---- Campos extras do cadastro (conforme a aba Config) ----
function cpfValido(c) {
  c = c.replace(/\D/g, "");
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0; for (let i = 0; i < t; i++) soma += Number(c[i]) * (t + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
}
const mascaraCpf = (v) => v.replace(/\D/g, "").slice(0, 11)
  .replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
$("#aba-cadastro").addEventListener("input", (e) => { if (e.target.dataset.campo === "cpf") e.target.value = mascaraCpf(e.target.value); });

function htmlExtras() {
  return camposAtivos().map((c) => `<input data-campo="${c.id}" type="${c.tipo}" placeholder="${esc(c.label)}"
    ${c.id === "cpf" ? 'inputmode="numeric"' : ""} autocomplete="off">`).join("");
}
function preencherExtras(el) {                       // recria os campos mantendo o que já foi digitado
  const antigos = {}; el.querySelectorAll("[data-campo]").forEach((i) => (antigos[i.dataset.campo] = i.value));
  el.innerHTML = htmlExtras();
  el.querySelectorAll("[data-campo]").forEach((i) => (i.value = antigos[i.dataset.campo] || ""));
}
const renderExtras = () => { preencherExtras($("#extra-titular")); $$("#convidados .conv-extra").forEach(preencherExtras); };

function lerExtras(el) {                             // valida e devolve { campo: valor }
  const dados = {};
  for (const i of el.querySelectorAll("[data-campo]")) {
    let v = i.value.trim(); if (!v) continue;
    const id = i.dataset.campo;
    if (id === "cpf") { if (!cpfValido(v)) throw new Error("CPF inválido: " + v); v = v.replace(/\D/g, ""); }
    if (id === "whatsapp") { v = v.replace(/\D/g, ""); if (v.length < 10 || v.length > 13) throw new Error("WhatsApp inválido: informe DDD + número"); }
    if (id === "email" && !/^\S+@\S+\.\S+$/.test(v)) throw new Error("E-mail inválido");
    dados[id] = v;
  }
  return dados;
}

$("#form-cadastro").addEventListener("submit", async (e) => {
  e.preventDefault();
  const tn = $("#titular-nome").value.trim(), ts = $("#titular-sobrenome").value.trim();
  if (!tn || !ts) return toast("Informe nome e sobrenome do titular", true);
  let pessoas;
  try {
    pessoas = [{ nome: tn, sobrenome: ts, tipo: "Titular", dados: lerExtras($("#extra-titular")) }];
    for (const row of $$("#convidados .conv")) {
      const [n, s] = [...row.querySelectorAll("input:not([data-campo])")].map((i) => i.value.trim());
      if (!n && !s) continue;
      if (!n || !s) return toast("Preencha nome e sobrenome de todos os convidados", true);
      pessoas.push({ nome: n, sobrenome: s, tipo: `Convidado de ${tn} ${ts}`, dados: lerExtras(row.querySelector(".conv-extra")) });
    }
  } catch (err) { return toast(err.message, true); }
  const btn = e.submitter; btn.disabled = true;
  try {
    // Transação: reserva números sequenciais sem risco de duplicar entre dispositivos
    const criados = await runTransaction(db, async (tx) => {
      const cRef = refCfg("contador");
      const cs = await tx.get(cRef);
      let n = cs.exists() ? cs.data().n : 0;
      const saida = [];
      for (const p of pessoas) {
        n++;
        const codigo = gerarToken();
        const reg = {
          ordem: n, nome: p.nome, sobrenome: p.sobrenome, nomeCompleto: `${p.nome} ${p.sobrenome}`,
          tipo: p.tipo, codigo, presente: false, horarioCheckin: null, dados: p.dados || {}
        };
        tx.set(refP(codigo), reg); // ID do documento = código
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

/* ---------- Compartilhar no WhatsApp ----------
   No celular: abre a folha de compartilhamento do Android com a imagem; escolha o WhatsApp e o contato.
   (O WhatsApp não permite escolher o contato por código quando há imagem anexada.)
   No computador: baixa a imagem e abre o WhatsApp Web com o número do participante, se houver. */
async function arquivoCredencial(p) {
  const c = await desenharCartao(p);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  return new File([blob], `${fmtOrdem(p.ordem)}-${p.nomeCompleto}`.replace(/[^\w\-]+/g, "_") + ".png", { type: "image/png" });
}
const textoCredencial = (p) =>
  `Olá, ${p.nome}! Sua credencial para ${eventoNome || "o evento"} (${fmtOrdem(p.ordem)}). Apresente o QR Code na entrada.`;
const waNumero = (d) => { d = String(d || "").replace(/\D/g, ""); return !d ? "" : d.length <= 11 ? "55" + d : d; };

async function compartilhar(lista) {
  try {
    const arquivos = await Promise.all(lista.map(arquivoCredencial));
    const texto = lista.length === 1 ? textoCredencial(lista[0]) : `Credenciais de ${eventoNome || "evento"}`;
    if (navigator.canShare?.({ files: arquivos })) {
      try { await navigator.share({ files: arquivos, text: texto, title: eventoNome || "Credencial" }); }
      catch (e) { if (e.name !== "AbortError") toast("Não foi possível compartilhar: " + e.message, true); }
      return;
    }
    arquivos.forEach((f, i) => setTimeout(() => baixarBlob(f, f.name), i * 500));
    const num = lista.length === 1 ? waNumero(lista[0].dados?.whatsapp) : "";
    const w = window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    toast(w ? "Imagem baixada: anexe no WhatsApp" : "Imagem baixada. Permita pop-ups para abrir o WhatsApp", !w);
  } catch (e) { toast("Erro ao gerar a credencial: " + e.message, true); }
}

async function mostrarResultado(lista) {
  const box = $("#resultado"); box.innerHTML = "<h2>Credenciais geradas</h2>";
  if (lista.length > 1) {
    const b = document.createElement("button");
    b.className = "btn azul grande"; b.textContent = "Baixar todos (PNG)";
    b.onclick = async () => { for (const p of lista) { await baixarCredencial(p); await new Promise((r) => setTimeout(r, 500)); } };
    box.appendChild(b);
    const z = document.createElement("button");
    z.className = "btn verde grande"; z.textContent = "Compartilhar todos no WhatsApp";
    z.onclick = () => compartilhar(lista);
    box.appendChild(z);
  }
  for (const p of lista) {
    const card = document.createElement("div"); card.className = "cartao";
    card.appendChild(await desenharCartao(p));
    const b = document.createElement("button");
    b.className = "btn azul"; b.textContent = `Baixar PNG ${fmtOrdem(p.ordem)}`;
    b.onclick = () => baixarCredencial(p);
    const z = document.createElement("button");
    z.className = "btn verde"; z.textContent = "WhatsApp";
    z.onclick = () => compartilhar([p]);
    card.appendChild(document.createElement("br")); card.appendChild(b); card.appendChild(document.createTextNode(" ")); card.appendChild(z);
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

// Dados extras exibidos na lista (o CPF não aparece na tela; vai só nos backups)
const resumo = (p) => Object.entries(p.dados || {}).filter(([k]) => k !== "cpf")
  .map(([k, v]) => `${esc(rotuloCampo(k))}: ${esc(v)}`).join(" · ");

function renderLista() {
  const q = $("#busca").value.trim().toLowerCase().replace(/^#/, "");
  const itens = participantes
    .filter((p) => filtro === "todos" || (filtro === "presentes" ? p.presente : !p.presente))
    .filter((p) => !q || p.nomeCompleto.toLowerCase().includes(q) || String(p.ordem).padStart(3, "0").includes(q) || String(p.ordem) === q || Object.values(p.dados || {}).some((v) => String(v).toLowerCase().includes(q)))
    .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR", { sensitivity: "base" }));
  $("#lista").innerHTML = itens.map((p) => `
    <li class="item ${p.presente ? "presente" : "ausente"}">
      <div><b class="nome">${esc(p.nomeCompleto)}</b>
        <small>${fmtOrdem(p.ordem)} · ${esc(p.tipo)}${p.presente ? " · ✔ Presente às " + fmtHora(p.horarioCheckin) : ""}</small>${resumo(p) ? `<small>${resumo(p)}</small>` : ""}</div>
      <div class="acoes"><button data-dl="${esc(p.codigo)}">PNG</button><button class="zap" data-zap="${esc(p.codigo)}">WhatsApp</button><button class="excluir" data-del="${esc(p.codigo)}">Excluir</button></div>
    </li>`).join("") || "<p class='dica'>Nenhum participante encontrado.</p>";
}

$("#lista").onclick = (e) => {
  const { dl, del, zap } = e.target.dataset;
  const p = participantes.find((x) => x.codigo === (dl || del || zap));
  if (!p) return;
  if (dl) baixarCredencial(p); else if (zap) compartilhar([p]); else pedirExclusao(p);
};

/* ---------- Exclusão de cadastros ---------- */
const fecharModal = () => ($("#modal").hidden = true);

// Exclui UM cadastro (o QR Code dele deixa de funcionar; a numeração dos demais não muda)
function pedirExclusao(p) {
  abrirModal("negado", `<h2>Excluir cadastro?</h2>
    <p><b>${fmtOrdem(p.ordem)} · ${esc(p.nomeCompleto)}</b></p>
    <p>O QR Code desta pessoa deixará de funcionar. Esta ação não pode ser desfeita.</p>`, [
    ["Sim, excluir", "vermelho", async () => {
      try { await deleteDoc(refP(p.codigo)); toast("Cadastro excluído"); }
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
        const docs = (await getDocs(colP())).docs;
        for (let i = 0; i < docs.length; i += 400) {           // lotes de até 400 (limite do Firestore: 500)
          const lote = writeBatch(db);
          docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
          await lote.commit();
        }
        await setDoc(refCfg("contador"), { n: 0 });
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
  const base = ["ordem", "nomeCompleto", "tipo", "codigo", "presente", "horarioCheckin"];
  const ids = [...new Set(participantes.flatMap((p) => Object.keys(p.dados || {})))];
  const cab = [...base, ...ids.map(rotuloCampo)];
  const cel = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const linhas = [...participantes].sort((a, b) => a.ordem - b.ordem)
    .map((p) => [...base.map((k) => cel(p[k])), ...ids.map((id) => cel(p.dados?.[id]))].join(";"));
  baixarBlob(new Blob(["\ufeff" + cab.map(cel).join(";") + "\n" + linhas.join("\n")], { type: "text/csv;charset=utf-8" }), "participantes.csv");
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
  if (!/^[A-Za-z0-9]{6,40}$/.test(entrada)) return null;   // só aceita códigos no formato esperado
  try { const s = await getDoc(refP(entrada)); return s.exists() ? s.data() : null; }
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
      const ref = refP(codigo);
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
  const jaTinhaControle = !!navigator.serviceWorker.controller;
  let recarregou = false;
  // Quando uma versão nova do app assume, recarrega uma vez para mostrar as novidades
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!jaTinhaControle || recarregou) return;
    recarregou = true; location.reload();
  });
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
}

const VERSAO = "1.1.0";   // atualize a cada Release
$("#versao").textContent = VERSAO;

/* =====================================================================
   TEMA — automático (segue o sistema), claro ou escuro
   ===================================================================== */
const mqEscuro = matchMedia("(prefers-color-scheme: dark)");
const prefTema = () => { try { return localStorage.getItem("entraai-tema") || "auto"; } catch (_) { return "auto"; } };
function aplicarTema() {
  const p = prefTema(), escuro = p === "escuro" || (p === "auto" && mqEscuro.matches);
  document.documentElement.dataset.tema = escuro ? "escuro" : "claro";
  document.querySelector('meta[name="theme-color"]').content = escuro ? "#0c3b2f" : "#0b5d46";
  $$("[data-tema-op]").forEach((b) => b.classList.toggle("ativa", b.dataset.temaOp === p));
}
$$("[data-tema-op]").forEach((b) => (b.onclick = () => {
  try { localStorage.setItem("entraai-tema", b.dataset.temaOp); } catch (_) { }
  aplicarTema();
}));
mqEscuro.addEventListener?.("change", aplicarTema);
aplicarTema();