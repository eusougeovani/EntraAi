/* =====================================================================
   CREDENCIAMENTO DE EVENTOS — app.js (Vanilla JS ES6 modular + Firebase v11)
   ===================================================================== */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
         getRedirectResult, onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, getDocs, writeBatch, deleteField, collection, onSnapshot, runTransaction }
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
let uid = null, emailUsuario = "", nomeUsuario = "";   // conta que fez login
let espaco = null;                                      // uid do dono da conta em uso (a própria ou a de quem convidou)
let evento = null;                                      // null = "Meu evento" (principal); texto = id de um evento criado em Config
let eventoArquivado = false, nomeLista = "";             // nomeLista: nome do evento como aparece na lista de eventos
let papel = "dono";                                     // "dono" | "admin" | "validador"
const base = (...seg) => evento ? ["usuarios", espaco, "eventos", evento, ...seg] : ["usuarios", espaco, ...seg];
const colP = () => collection(db, ...base("participantes"));
const refP = (codigo) => doc(db, ...base("participantes", codigo));
const refCfg = (nome) => doc(db, ...base("config", nome));
const refEquipe = () => doc(db, "usuarios", espaco, "config", "equipe");   // a equipe é da conta: vale para todos os eventos
// Dados pessoais (CPF, WhatsApp...) ficam em "privado", legíveis só por dono e administradores
const colPriv = () => collection(db, ...base("privado"));
const refPriv = (codigo) => doc(db, ...base("privado", codigo));
let privados = {}, carregado = false, migracaoFalhou = false, migrando = false;
const dadosDe = (p) => privados[p.codigo] || p.dados || {};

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
let rascunho  = { ativos: [], personalizados: [] };   // edição na aba Config (antes de salvar)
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
  if (!user) { uid = null; espaco = null; pararTudo(); $("#app").hidden = true; $("#tela-login").hidden = false; return; }
  uid = user.uid; emailUsuario = (user.email || "").toLowerCase(); nomeUsuario = user.displayName || user.email || "";
  mostrarMsgLogin("");
  $("#tela-login").hidden = true; $("#app").hidden = false;
  $("#avatar-letra").textContent = (user.displayName || user.email || "?").trim()[0].toUpperCase();
  $("#cfg-conta").textContent = user.displayName ? `${user.displayName} · ${user.email}` : user.email;
  iniciarSessao();
});

$("#cfg-sair").onclick = () => signOut(auth);
$("#avatar").onclick = () => $('[data-aba="config"]').click();   // avatar abre Config (conta, tema, sair)

function pararTudo() { unsubs.forEach((u) => u()); unsubs = []; pararCamera(); }

/* =====================================================================
   SINCRONIZAÇÃO EM TEMPO REAL
   ===================================================================== */
function iniciarSincronizacao() {
  pararTudo();
  const erro = (e) => {
    if (e.code === "permission-denied" && espaco !== uid) {   // o dono encerrou o seu acesso à equipe
      toast("Seu acesso a este evento foi encerrado. Voltando ao seu evento.", true);
      try { localStorage.removeItem("entraai-espaco"); } catch (_) {}
      return entrar({ uid, evento: null, papel: "dono", nome: "", principal: true });
    }
    toast(e.code === "permission-denied"
      ? "Sem permissão no Firestore: publique as regras novas (firestore.rules) e atualize o app."
      : "Erro de sincronização: " + e.code, true);
  };
  unsubs.push(onSnapshot(colP(), (snap) => {
    participantes = snap.docs.map((d) => d.data());
    carregado = true;
    renderLista(); renderContador();
    if (papel !== "validador") migrarDados();
  }, erro));
  if (papel !== "validador") unsubs.push(onSnapshot(colPriv(), (snap) => {   // o validador nunca recebe dados pessoais
    privados = {}; snap.docs.forEach((d) => (privados[d.id] = d.data().dados || {}));
    renderLista();
  }, erro));
  unsubs.push(onSnapshot(refCfg("evento"), (s) => {
    const d = s.exists() ? s.data() : {};
    eventoNome = d.nome || ""; empresaNome = d.empresa || ""; $("#empresa-sub").textContent = empresaNome;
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
  if (papel === "dono") unsubs.push(onSnapshot(refEquipe(), (s) => {
    const d = s.exists() ? s.data() : {};
    equipe = { admins: d.admins || [], validador: d.validador || [] };
    renderEquipe();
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
    if (evento) await setDoc(doc(db, "usuarios", espaco, "eventos", evento), { nome }, { merge: true });   // nome na lista de eventos
    await setDoc(refCfg("campos"), { ativos: rascunho.ativos, personalizados: rascunho.personalizados });
    toast("Configurações salvas");
  } catch (err) { toast("Não foi possível salvar: " + (err.code || err.message), true); }
};
$("#evento").addEventListener("click", () => $('[data-aba="config"]').click());  // toque no título abre a Config

function renderContador() {
  const pres = participantes.filter((p) => p.presente).length, tot = participantes.length;
  $("#contador").textContent = `Presentes: ${pres} / Total: ${tot}`;
  const pct = tot ? Math.round((pres / tot) * 100) : 0;
  $("#barra-pres").style.width = pct + "%"; $("#pct").textContent = tot ? pct + "%" : "";
}

// Cadastros antigos guardavam os dados pessoais no próprio documento (legível pelo validador): move para "privado"
async function migrarDados() {
  const antigos = participantes.filter((p) => p.dados && Object.keys(p.dados).length);
  if (!antigos.length || migrando || migracaoFalhou) return;
  migrando = true;
  try {
    for (let i = 0; i < antigos.length; i += 100) {
      const lote = writeBatch(db);
      antigos.slice(i, i + 100).forEach((p) => { lote.set(refPriv(p.codigo), { dados: p.dados }); lote.update(refP(p.codigo), { dados: deleteField() }); });
      await lote.commit();
    }
  } catch (_) { migracaoFalhou = true; }
  migrando = false;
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
   EQUIPE — várias contas Google no mesmo evento
   dono: tudo, inclusive a equipe | administrador: cadastra, edita e exclui um a um
   validador: vê a lista e confirma presença pelo Scanner, sem ver dados pessoais
   (a permissão real é garantida pelas regras do Firestore; a tela só esconde o que não cabe ao papel)
   ===================================================================== */
let equipe = { admins: [], validador: [] };
let eqPapel = "admin";
let espacosCache = [];
const ROTULO_PAPEL = { dono: "Dono", admin: "Administrador", validador: "Validador" };

// Tudo que esta conta pode abrir: os eventos da própria conta + os das contas que a convidaram
const chave = (e) => `${e.uid}|${e.evento || ""}`;
const chaveAtual = () => `${espaco}|${evento || ""}`;
const rotuloEvento = (e) => e.uid === uid
  ? (e.principal ? `Meu evento${e.nome ? ": " + e.nome : ""}` : e.nome || "Evento sem nome")
  : `${e.nome || (e.principal ? "Evento principal" : "Evento")} · ${e.dono} (${ROTULO_PAPEL[e.papel]})`;

async function listarEspacos() {
  const contas = [{ uid, papel: "dono", dono: "" }];
  try {
    const convites = await getDocs(collection(db, "acessos", emailUsuario, "espacos"));
    for (const c of convites.docs) {
      try {   // o convite só vale se o dono ainda mantém esta conta na equipe (senão a leitura é negada)
        const eq = (await getDoc(doc(db, "usuarios", c.id, "config", "equipe"))).data() || {};
        const aqui = (eq.admins || []).includes(emailUsuario) ? "admin" : (eq.validador || []).includes(emailUsuario) ? "validador" : null;
        if (aqui) contas.push({ uid: c.id, papel: aqui, dono: c.data().donoNome || c.data().donoEmail || "outra conta" });
      } catch (_) { /* sem acesso: ignora */ }
    }
  } catch (_) {}
  const itens = [];
  for (const conta of contas) {
    let nomePrincipal = "", principalArquivado = false;
    try { const s = await getDoc(doc(db, "usuarios", conta.uid, "config", "evento")); nomePrincipal = s.exists() ? s.data().nome || "" : ""; } catch (_) {}
    const extras = [];
    try {
      (await getDocs(collection(db, "usuarios", conta.uid, "eventos"))).docs.forEach((d) => {
        const x = d.data() || {};
        if (d.id === "principal") principalArquivado = !!x.arquivado;     // metadados do "Meu evento"
        else extras.push({ ...conta, evento: d.id, nome: x.nome || "", arquivado: !!x.arquivado, criadoEm: x.criadoEm || "" });
      });
    } catch (_) {}
    itens.push({ ...conta, evento: null, nome: nomePrincipal, principal: true, arquivado: principalArquivado });
    itens.push(...extras.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
  }
  return itens;
}

async function iniciarSessao() {
  espacosCache = await listarEspacos();
  let salvo = null; try { salvo = localStorage.getItem("entraai-espaco"); } catch (_) {}
  const alvo = espacosCache.find((e) => chave(e) === salvo);
  if (alvo) return entrar(alvo);
  const ativos = espacosCache.filter((e) => !e.arquivado);
  if (ativos.length > 1) return abrirEscolhaEspaco();
  entrar(ativos[0] || espacosCache[0]);
}

function abrirEscolhaEspaco(arquivados = false) {
  const lista = espacosCache.filter((e) => !!e.arquivado === arquivados);
  const botoes = lista.map((e) => [rotuloEvento(e), espaco && chave(e) === chaveAtual() ? "azul" : "cinza", () => { fecharModal(); entrar(e); }]);
  const nArq = espacosCache.filter((e) => e.arquivado).length;
  if (!arquivados && nArq) botoes.push([`Ver arquivados (${nArq})`, "cinza", () => abrirEscolhaEspaco(true)]);
  if (arquivados) botoes.push(["Voltar", "cinza", () => abrirEscolhaEspaco(false)]);
  else if (espaco) botoes.push(["Cancelar", "cinza", fecharModal]);
  abrirModal("escolha", `<h2>${arquivados ? "Eventos arquivados" : "Escolha o evento"}</h2>${lista.length ? "" : '<p class="dica">Nenhum evento aqui.</p>'}`, botoes);
}

function entrar(alvo) {
  espaco = alvo.uid; evento = alvo.evento || null; papel = alvo.papel; eventoArquivado = !!alvo.arquivado; nomeLista = alvo.nome || "";   // (antes de qualquer espera)
  try { localStorage.setItem("entraai-espaco", chaveAtual()); } catch (_) {}
  document.body.dataset.papel = papel;
  const chip = $("#chip-papel"); chip.hidden = papel === "dono"; chip.textContent = `Equipe · ${ROTULO_PAPEL[papel]}`;
  $("#chip-arq").hidden = !eventoArquivado;
  $("#cfg-espaco").textContent = `Você está em: ${rotuloEvento({ principal: !evento, nome: "", dono: "", ...alvo })}${eventoArquivado ? " (arquivado)" : ""}.`;
  $("#ev-arquivar").textContent = eventoArquivado ? "Restaurar evento" : "Arquivar evento";
  $("#ev-excluir").hidden = !evento;
  privados = {}; carregado = false; migracaoFalhou = false; $("#empresa-sub").textContent = "";
  participantes = []; eventoNome = ""; $("#evento").value = ""; renderLista(); renderContador();
  iniciarSincronizacao();
  $(papel === "validador" ? '[data-aba="leitor"]' : '[data-aba="cadastro"]').click();   // abre a aba certa para o papel
}

$("#cfg-trocar").onclick = async () => {
  espacosCache = await listarEspacos();
  if (espacosCache.length < 2) return toast("Você só tem este evento por enquanto");
  abrirEscolhaEspaco();
};

// ---- Eventos da conta (somente o dono): criar, arquivar/restaurar e excluir ----
$("#ev-novo").onclick = () => {
  abrirModal("", `<h2>Novo evento</h2><input id="ev-nome" placeholder="Nome do evento" maxlength="60" autocomplete="off">`, [
    ["Criar evento", "azul", async () => {
      const nome = $("#ev-nome").value.trim();
      if (!nome) return toast("Informe o nome do evento", true);
      const id = "e" + Date.now().toString(36) + gerarToken().slice(0, 4).toLowerCase();
      try {
        const lote = writeBatch(db);
        lote.set(doc(db, "usuarios", uid, "eventos", id), { nome, arquivado: false, criadoEm: new Date().toISOString() });
        lote.set(doc(db, "usuarios", uid, "eventos", id, "config", "evento"), { nome, empresa: "" });
        await lote.commit();
        fecharModal(); espacosCache = await listarEspacos();
        const novo = espacosCache.find((e) => e.uid === uid && e.evento === id);
        if (novo) entrar(novo);
        toast("Evento criado");
      } catch (e) { toast("Não foi possível criar: " + (e.code || e.message), true); }
    }],
    ["Cancelar", "cinza", fecharModal]
  ]);
};

$("#ev-arquivar").onclick = async () => {
  const arquivar = !eventoArquivado;
  try {
    await setDoc(doc(db, "usuarios", uid, "eventos", evento || "principal"),
      { arquivado: arquivar, ...(evento ? {} : { nome: "Meu evento" }) }, { merge: true });
    toast(arquivar ? "Evento arquivado" : "Evento restaurado");
    espacosCache = await listarEspacos();
    const atual = espacosCache.find((e) => chave(e) === chaveAtual());
    if (arquivar && espacosCache.some((e) => !e.arquivado)) abrirEscolhaEspaco(); else if (atual) entrar(atual);
  } catch (e) { toast("Não foi possível alterar: " + (e.code || e.message), true); }
};

async function apagarColecao(ref) {
  const docs = (await getDocs(ref)).docs;
  for (let i = 0; i < docs.length; i += 400) {
    const lote = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
    await lote.commit();
  }
}

$("#ev-excluir").onclick = () => {
  if (!evento) return;
  const esperado = eventoNome || nomeLista || "EXCLUIR";
  abrirModal("negado", `<h2>Excluir este evento?</h2>
    <p>Serão apagados <b>todos os cadastros, dados pessoais e configurações</b> deste evento. Esta ação não pode ser desfeita. Baixe o backup antes.</p>
    <input id="confirma-nome" placeholder="Digite “${esc(esperado)}” para confirmar" autocomplete="off">`, [
    ["Excluir evento", "vermelho", async () => {
      if ($("#confirma-nome").value.trim().toLowerCase() !== esperado.trim().toLowerCase()) return toast("Digite o nome do evento para confirmar", true);
      try {
        await apagarColecao(colP()); await apagarColecao(colPriv());
        const lote = writeBatch(db);
        ["evento", "campos", "contador"].forEach((n) => lote.delete(refCfg(n)));
        lote.delete(doc(db, "usuarios", uid, "eventos", evento));
        await lote.commit();
        fecharModal(); toast("Evento excluído");
        espacosCache = await listarEspacos();
        entrar(espacosCache.find((e) => e.uid === uid && e.principal));
      } catch (e) { toast("Não foi possível excluir: " + (e.code || e.message), true); }
    }],
    ["Cancelar", "cinza", fecharModal]
  ]);
};

// ---- Gerenciar a equipe (somente o dono) ----
$$("[data-eq-papel]").forEach((b) => (b.onclick = () => {
  eqPapel = b.dataset.eqPapel;
  $$("[data-eq-papel]").forEach((x) => x.classList.toggle("ativa", x === b));
}));

function renderEquipe() {
  const itens = [...equipe.admins.map((e) => [e, "Administrador"]), ...equipe.validador.map((e) => [e, "Validador"])];
  $("#eq-lista").innerHTML = itens.map(([e, p]) => `<div class="sw"><span>${esc(e)}<small class="dica">${p}</small></span>
    <span class="acoes-eq"><button type="button" class="mini-btn" data-eq-conv="${esc(e)}">Convite</button>
    <button type="button" class="rm-campo" data-eq-rm="${esc(e)}" aria-label="Remover">✕</button></span></div>`).join("")
    || '<p class="dica">Ninguém na equipe ainda.</p>';
}

$("#eq-add").onclick = async () => {
  const email = $("#eq-email").value.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast("E-mail inválido", true);
  if (email === emailUsuario) return toast("Esse é o seu e-mail: você já é o dono", true);
  if (equipe.admins.includes(email) || equipe.validador.includes(email)) return toast("Essa pessoa já está na equipe", true);
  const nova = { admins: [...equipe.admins], validador: [...equipe.validador] };
  nova[eqPapel === "admin" ? "admins" : "validador"].push(email);
  try {
    const lote = writeBatch(db);
    lote.set(refEquipe(), nova);
    lote.set(doc(db, "acessos", email, "espacos", uid), { donoEmail: emailUsuario, donoNome: nomeUsuario, papel: eqPapel, em: new Date().toISOString() });
    await lote.commit();
    $("#eq-email").value = "";
    toast("Pessoa adicionada. Toque em “Convite” para avisá-la.");
  } catch (e) { toast("Não foi possível adicionar: " + (e.code || e.message), true); }
};

$("#eq-lista").addEventListener("click", (e) => {
  const rm = e.target.dataset.eqRm, cv = e.target.dataset.eqConv;
  if (rm) pedirRemocao(rm); else if (cv) enviarConvite(cv);
});

function pedirRemocao(email) {
  abrirModal("negado", `<h2>Remover da equipe?</h2><p><b>${esc(email)}</b> perderá o acesso a este evento.</p>`, [
    ["Sim, remover", "vermelho", async () => {
      const nova = { admins: equipe.admins.filter((x) => x !== email), validador: equipe.validador.filter((x) => x !== email) };
      try {
        const lote = writeBatch(db);
        lote.set(refEquipe(), nova);
        lote.delete(doc(db, "acessos", email, "espacos", uid));
        await lote.commit(); toast("Pessoa removida da equipe");
      } catch (e) { toast("Não foi possível remover: " + (e.code || e.message), true); }
      fecharModal();
    }],
    ["Cancelar", "cinza", fecharModal]
  ]);
}

async function enviarConvite(email) {
  const texto = `Você foi convidado(a) para a equipe de eventos de ${nomeUsuario || "um organizador"} no EntraAí. Entre com a conta Google ${email} em ${location.origin} e, na aba Config, toque em “Trocar de evento”.`;
  if (navigator.share) { try { await navigator.share({ text: texto }); } catch (_) {} return; }
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
}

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
  if (eventoArquivado) return toast("Evento arquivado: restaure em Config para editar", true);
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
        const reg = { ordem: n, nome: p.nome, sobrenome: p.sobrenome, nomeCompleto: `${p.nome} ${p.sobrenome}`,
                      tipo: p.tipo, codigo, presente: false, horarioCheckin: null };
        tx.set(refP(codigo), reg); // ID do documento = código
        if (p.dados && Object.keys(p.dados).length) tx.set(refPriv(codigo), { dados: p.dados });   // dados pessoais, fora do cadastro público
        saida.push({ ...reg, dados: p.dados || {} });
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
    const num = lista.length === 1 ? waNumero(dadosDe(lista[0]).whatsapp) : "";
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

// Dados extras exibidos na lista (o CPF não aparece aqui; só nos detalhes e nos backups)
const resumo = (p) => Object.entries(dadosDe(p)).filter(([k]) => k !== "cpf")
  .map(([k, v]) => `${esc(rotuloCampo(k))}: ${esc(fmtValor(k, v))}`).join(" · ");
const fmtTel = (d) => { d = String(d).replace(/\D/g, ""); if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d; };
const fmtValor = (id, v) => id === "cpf" ? mascaraCpf(String(v)) : id === "whatsapp" ? fmtTel(v) : v;
const iniciais = (nome) => nome.split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
const ILUSTRACAO = '<svg viewBox="0 0 96 96" fill="none" aria-hidden="true"><rect x="22" y="10" width="52" height="68" rx="10" fill="currentColor" opacity=".16"/><rect x="22" y="10" width="52" height="68" rx="10" stroke="currentColor" stroke-width="3"/><rect x="32" y="22" width="12" height="12" rx="2" fill="currentColor"/><rect x="52" y="22" width="12" height="12" rx="2" fill="currentColor"/><rect x="32" y="42" width="12" height="12" rx="2" fill="currentColor"/><rect x="52" y="46" width="8" height="8" rx="2" fill="currentColor"/><circle cx="68" cy="72" r="16" fill="currentColor"/><path d="M60 72l6 6 11-12" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderLista() {
  if (!carregado) { $("#lista").innerHTML = '<li class="sk"></li><li class="sk"></li><li class="sk"></li><li class="sk"></li>'; return; }
  const q = $("#busca").value.trim().toLowerCase().replace(/^#/, "");
  const itens = participantes
    .filter((p) => filtro === "todos" || (filtro === "presentes" ? p.presente : !p.presente))
    .filter((p) => !q || p.nomeCompleto.toLowerCase().includes(q) || String(p.ordem).padStart(3, "0").includes(q) || String(p.ordem) === q || Object.values(dadosDe(p)).some((v) => String(v).toLowerCase().includes(q)))
    .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR", { sensitivity: "base" }));
  if (!itens.length) {
    $("#lista").innerHTML = !participantes.length
      ? `<li class="vazio">${ILUSTRACAO}<h3>Nenhum participante ainda</h3><p>Cadastre o primeiro para gerar a credencial com QR Code.</p>${papel !== "validador" ? '<button type="button" class="btn azul" data-ir="cadastro">Cadastrar participante</button>' : ""}</li>`
      : `<li class="vazio"><h3>Nada encontrado</h3><p>Tente outro nome, número ou filtro.</p></li>`;
    return;
  }
  $("#lista").innerHTML = itens.map((p) => `
    <li class="item ${p.presente ? "presente" : "ausente"}" data-cod="${esc(p.codigo)}">
      <span class="avatar-item">${p.presente ? "✓" : esc(iniciais(p.nomeCompleto))}</span>
      <div class="item-txt"><b class="nome">${esc(p.nomeCompleto)}</b>
        <small>${fmtOrdem(p.ordem)} · ${esc(p.tipo)}${p.presente ? " · ✔ Presente às " + fmtHora(p.horarioCheckin) : ""}</small>${resumo(p) ? `<small>${resumo(p)}</small>` : ""}</div>
      <span class="seta" aria-hidden="true">›</span>
    </li>`).join("");
}

// Folha de detalhes: dados completos (só para dono/administrador) e ações da pessoa
function abrirDetalhes(p) {
  const linhas = Object.entries(dadosDe(p)).map(([k, v]) => `<div><dt>${esc(rotuloCampo(k))}</dt><dd>${esc(fmtValor(k, v))}</dd></div>`).join("");
  const botoes = [
    ["Baixar credencial (PNG)", "azul", () => { fecharModal(); baixarCredencial(p); }],
    ["Enviar no WhatsApp", "verde", () => { fecharModal(); compartilhar([p]); }]
  ];
  if (papel !== "validador") botoes.push(["Excluir cadastro", "perigo-suave", () => pedirExclusao(p)]);
  botoes.push(["Fechar", "cinza", fecharModal]);
  abrirModal("detalhes", `<span class="avatar-item grande ${p.presente ? "ok" : ""}">${p.presente ? "✓" : esc(iniciais(p.nomeCompleto))}</span>
    <h2>${esc(p.nomeCompleto)}</h2><p class="dica">${fmtOrdem(p.ordem)} · ${esc(p.tipo)}</p>
    <p class="status ${p.presente ? "ok" : ""}">${p.presente ? "✔ Presente às " + fmtHora(p.horarioCheckin) : "Ainda não entrou"}</p>
    ${linhas ? `<dl class="det">${linhas}</dl>` : ""}`, botoes);
}

$("#lista").onclick = (e) => {
  const ir = e.target.closest("[data-ir]");
  if (ir) return $(`[data-aba="${ir.dataset.ir}"]`).click();
  const li = e.target.closest(".item");
  const p = li && participantes.find((x) => x.codigo === li.dataset.cod);
  if (p) abrirDetalhes(p);
};

/* ---------- Exclusão de cadastros ---------- */
const fecharModal = () => ($("#modal").hidden = true);

// Exclui UM cadastro (o QR Code dele deixa de funcionar; a numeração dos demais não muda)
function pedirExclusao(p) {
  abrirModal("negado", `<h2>Excluir cadastro?</h2>
    <p><b>${fmtOrdem(p.ordem)} · ${esc(p.nomeCompleto)}</b></p>
    <p>O QR Code desta pessoa deixará de funcionar. Esta ação não pode ser desfeita.</p>`, [
    ["Sim, excluir", "vermelho", async () => {
      try { const lote = writeBatch(db); lote.delete(refP(p.codigo)); lote.delete(refPriv(p.codigo)); await lote.commit(); toast("Cadastro excluído"); }
      catch (e) { toast("Erro ao excluir: " + (e.code || e.message), true); }
      fecharModal();
    }],
    ["Cancelar", "cinza", fecharModal]
  ]);
}

// Exclui TODOS os cadastros e reinicia a numeração em #001 (exige digitar EXCLUIR)
function pedirExclusaoTotal() {
  if (papel !== "dono") return toast("Só o dono do evento pode excluir todos os cadastros", true);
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
        const priv = (await getDocs(colPriv())).docs;
        for (let i = 0; i < priv.length; i += 400) {
          const lote = writeBatch(db);
          priv.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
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
  new Blob([JSON.stringify(participantes.map((p) => ({ ...p, dados: dadosDe(p) })), null, 2)], { type: "application/json" }), "participantes.json");
$("#btn-csv").onclick = () => {
  const base = ["ordem", "nomeCompleto", "tipo", "codigo", "presente", "horarioCheckin"];
  const ids = [...new Set(participantes.flatMap((p) => Object.keys(dadosDe(p))))];
  const cab = [...base, ...ids.map(rotuloCampo)];
  const cel = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const linhas = [...participantes].sort((a, b) => a.ordem - b.ordem)
    .map((p) => [...base.map((k) => cel(p[k])), ...ids.map((id) => cel(dadosDe(p)[id]))].join(";"));
  baixarBlob(new Blob(["\ufeff" + cab.map(cel).join(";") + "\n" + linhas.join("\n")], { type: "text/csv;charset=utf-8" }), "participantes.csv");
};

/* =====================================================================
   SOM DO SCANNER — gerado no próprio aparelho (WebAudio), sem arquivos e funciona offline
   lido: bip curto ao ler um QR válido | ok: presença confirmada | negado: QR inválido ou já usado
   ===================================================================== */
let audioCtx = null;
const somLigado = () => { try { return localStorage.getItem("entraai-som") !== "0"; } catch (_) { return true; } };
function desbloquearAudio() {                       // os navegadores só liberam o som depois de um toque do usuário
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (_) {}
}
addEventListener("pointerdown", desbloquearAudio, { passive: true });
function tom(freq, inicio, dur, tipo = "sine", vol = 0.35) {
  const t0 = audioCtx.currentTime + inicio, o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = tipo; o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(audioCtx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
const SONS = {
  lido:   () => tom(1200, 0, 0.09, "square", 0.12),
  ok:     () => { tom(660, 0, 0.12); tom(880, 0.11, 0.12); tom(1320, 0.22, 0.22); },                       // três notas subindo
  negado: () => { tom(220, 0, 0.22, "sawtooth", 0.22); tom(165, 0.25, 0.3, "sawtooth", 0.22); }            // dois graves descendo
};
function som(nome) {
  if (!somLigado()) return;
  desbloquearAudio(); if (!audioCtx) return;
  const tocar = () => { try { SONS[nome](); } catch (_) {} };
  audioCtx.state === "running" ? tocar() : audioCtx.resume().then(tocar).catch(() => {});
}
$("#cfg-som").checked = somLigado();
$("#cfg-som").onchange = (e) => {
  try { localStorage.setItem("entraai-som", e.target.checked ? "1" : "0"); } catch (_) {}
  if (e.target.checked) som("ok");
};
$("#cfg-testar-som").onclick = () => {
  if (!somLigado()) return toast("O som está desligado");
  desbloquearAudio(); som("lido");
  setTimeout(() => som("ok"), 500); setTimeout(() => som("negado"), 1400);
};

/* =====================================================================
   ABA 3 — SCANNER (leitor de QR Code)
   ===================================================================== */
let scanner = null, camLigada = false, processando = false;

async function ligarCamera() {
  if (camLigada) return;
  if (!scanner) scanner = new Html5Qrcode("leitor");
  try {
    await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } }, aoLer, () => {});
    camLigada = true; processando = false;
    $("#status-camera").textContent = "📷 Câmera ativa — aponte para o QR Code.";
  } catch (e) {
    $("#status-camera").textContent = "Não foi possível abrir a câmera. Verifique a permissão e se o site está em HTTPS.";
  }
}
async function pararCamera() {
  if (scanner && camLigada) { try { await scanner.stop(); } catch (_) {} camLigada = false; }
  $("#status-camera").textContent = "Câmera desligada.";
}
$("#btn-camera").onclick = ligarCamera;

function aoLer(texto) {
  if (processando) return;
  processando = true;           // evita leituras duplicadas
  try { scanner.pause(true); } catch (_) {}
  validar(texto);
}
function liberarLeitor() {
  $("#modal").hidden = true;
  try { if (camLigada) scanner.resume(); } catch (_) {}
  processando = false;
}

$("#btn-manual").onclick = () => {
  const v = $("#manual").value.trim();
  if (!v || processando) return;
  processando = true; try { scanner?.pause(true); } catch (_) {}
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
  const vibra = { negado: [200, 100, 200], leitura: [80], sucesso: [60] }[classe];
  if (vibra && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(vibra);
}

const negado = (titulo, corpo) => { som("negado");
  abrirModal("negado", `<h2>${titulo}</h2><p>${corpo}</p>`, [["Ler próximo", "vermelho", liberarLeitor]]); }

async function validar(entrada) {
  const p = await buscar(entrada);
  if (!p) return negado("QR Code inválido ou não encontrado", "Confira o código ou use a validação manual.");
  if (p.presente) return negado("ACESSO NEGADO", `Este QR Code já foi utilizado por <b>${esc(p.nomeCompleto)}</b> às <b>${fmtHora(p.horarioCheckin)}</b>.`);
  som("lido");
  abrirModal("leitura", `<div class="ordem">${fmtOrdem(p.ordem)}</div><div class="pessoa">${esc(p.nomeCompleto)}</div>
      <p>Deseja marcar presença para este participante?</p>`, [
    ["Sim, marcar presença", "verde", () => confirmar(p.codigo)],
    ["Não / Cancelar", "cinza", liberarLeitor]
  ]);
}

async function confirmar(codigo) {
  if (eventoArquivado) return toast("Evento arquivado: restaure em Config para confirmar presenças", true);
  try {
    // Transação garante que dois celulares não confirmem o mesmo QR ao mesmo tempo
    const r = await runTransaction(db, async (tx) => {
      const ref = refP(codigo);
      const s = await tx.get(ref);
      if (!s.exists()) return { invalido: true };
      if (s.data().presente) return { ja: s.data() };
      tx.update(ref, { presente: true, horarioCheckin: new Date().toISOString() });
      return { ok: true, p: s.data() };
    });
    if (r.invalido) return negado("QR Code inválido ou não encontrado", "");
    if (r.ja) return negado("ACESSO NEGADO", `Este QR Code já foi utilizado por <b>${esc(r.ja.nomeCompleto)}</b> às <b>${fmtHora(r.ja.horarioCheckin)}</b>.`);
    som("ok");
    abrirModal("sucesso", `<div class="check-grande">✓</div><h2>Presença confirmada</h2><p class="pessoa">${esc(r.p.nomeCompleto)}</p>`, []);
    setTimeout(liberarLeitor, 1300);   // fecha sozinho e libera o próximo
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
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

const VERSAO = "1.0.0";   // atualize a cada Release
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
  try { localStorage.setItem("entraai-tema", b.dataset.temaOp); } catch (_) {}
  aplicarTema();
}));
mqEscuro.addEventListener?.("change", aplicarTema);
aplicarTema();

/* Cabeçalho compacto ao rolar (com histerese para não "tremer") */
let compacto = false;
addEventListener("scroll", () => {
  if (!compacto && scrollY > 70) compacto = true; else if (compacto && scrollY < 5) compacto = false;
  $(".topo").classList.toggle("compacto", compacto);
}, { passive: true });
