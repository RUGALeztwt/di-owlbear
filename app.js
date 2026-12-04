// Painel do Bestiário DI dentro do Owlbear Rodeo.
import OBR, { sdk } from "./obr.js?v=3";
import { META, SOLTO, CANAL, K, NOME_PERIGO, ler, grava, rnd, h, iconeDado, textoMesa, limpaImport, quadradosDoToken, escalaPara } from "./comum.js?v=3";

const Motor = window.Motor;
const $ = (id) => document.getElementById(id);
const conteudo = $("conteudo"), bandeja = $("bandeja"), anuncio = $("anuncio");

let papel = null, cenaPronta = false;
let dados = ler(K.dados, null);
let porId = new Map();
let itens = [], assinatura = "";
let selecaoIds = [];
let aba = "seres", serAberto = null, importando = false;
let busca = "", buscaLigar = "", trocando = false, ligandoVarios = false;
let historico = ler(K.hist, []);
let ultimo = null, livreExpr = "", livreErro = "", erroImport = "";
let telaTokens = false, envio = null, tokNome = ler(K.tokNome, false);

const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const hora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const nomeSer = (s) => s.nome || s.apelido || s.id;
const nomeToken = (t) => (t.name && t.name.trim()) || "token sem nome";
const plural = (n, um, varios) => n + " " + (n === 1 ? um : varios);
const ocupa = (n) => n + "×" + n + (n === 1 ? " quadrado" : " quadrados");
function indexa() { porId = new Map(((dados && dados.seres) || []).map((s) => [s.id, s])); }
function temFicha(f) {
  return !!f && (f.barras.length + f.ataques.length + f.testes.length + f.mecanicas.length + f.atributos.length > 0 || f.couraca > 0 || f.tatica.trim() !== "");
}
const metaDe = (t) => (t && t.metadata && t.metadata[META]) || null;
const selecionados = () => itens.filter((i) => selecaoIds.includes(i.id));

// ---------- tokens ----------
function trocaItem(id, fn) { itens = itens.map((i) => (i.id === id ? fn(i) : i)); }
async function gravaMeta(ids, fazMeta, escalaN) {
  const novos = new Map();
  for (const id of ids) {
    const t = itens.find((i) => i.id === id);
    if (!t) continue;
    const m = fazMeta(metaDe(t), t);
    novos.set(id, m);
    trocaItem(id, (i) => {
      const md = Object.assign({}, i.metadata);
      if (m) { md[META] = m; delete md[SOLTO]; } else { delete md[META]; md[SOLTO] = true; }
      const e = escalaN ? escalaPara(i, escalaN(m)) : null;
      return Object.assign({}, i, { metadata: md }, e ? { scale: e } : {});
    });
  }
  render();
  try {
    await OBR.scene.items.updateItems((i) => novos.has(i.id), (lista) => {
      for (const it of lista) {
        const m = novos.get(it.id);
        if (m) { it.metadata[META] = m; delete it.metadata[SOLTO]; } else { delete it.metadata[META]; it.metadata[SOLTO] = true; }
        if (escalaN) { const e = escalaPara(it, escalaN(m)); if (e) { it.scale.x = e.x; it.scale.y = e.y; } }
      }
    });
  } catch (err) {
    OBR.notification.show("Não consegui mudar o token: " + (err && err.message ? err.message : err), "ERROR");
  }
}
function ligar(ids, serId) {
  const s = porId.get(serId);
  if (!s) return;
  trocando = false; ligandoVarios = false; buscaLigar = "";
  aba = "selecao";
  gravaMeta(ids, () => ({ ser: serId, barras: {}, estados: [], quadrados: s.quadrados }), () => s.quadrados);
}
function ajustar(ids) {
  gravaMeta(ids, (m) => m, (m) => tamanhoDe(m));
}
function desligar(ids) { trocando = false; gravaMeta(ids, () => null); }
function mudaToken(id, fn) {
  gravaMeta([id], (m) => {
    const novo = { ser: m.ser, barras: Object.assign({}, m.barras), estados: Array.isArray(m.estados) ? m.estados.slice() : [] };
    if (m.quadrados) novo.quadrados = m.quadrados;
    fn(novo);
    return novo;
  });
}
// O tamanho certo deste token: o que ele guardou ao ser ligado (um filhote pode ser menor) ou o do ser.
function tamanhoDe(m) { const s = m && porId.get(m.ser); return (m && m.quadrados) || (s ? s.quadrados : 1); }
const valorBarra = (m, b) => (m && m.barras && Number.isFinite(m.barras[b.id]) ? m.barras[b.id] : b.max);

// ---------- rolagens ----------
function registra(e, origem) {
  e.hora = hora();
  e.origem = origem || "";
  if (e.tipo !== "barra") e.texto = textoMesa(e);
  e.mostrado = false;
  historico.unshift(e);
  if (historico.length > 40) historico.length = 40;
  grava(K.hist, historico);
  ultimo = e;
  render();
  anuncio.textContent = "";
  setTimeout(() => { anuncio.textContent = resumo(e); }, 40);
}
function resumo(e) {
  if (e.tipo === "ataque") return e.titulo + ": " + e.total + " de dano";
  if (e.tipo === "teste") return e.titulo + ": " + plural(e.sucessos, "sucesso", "sucessos") + ", " + e.rotulo;
  if (e.tipo === "barra") return e.titulo + ". " + e.texto;
  return e.titulo + ": " + e.total;
}
async function mostrar(e) {
  if (!e || !e.texto || e.mostrado) return;
  try {
    await OBR.broadcast.sendMessage(CANAL, { texto: e.texto }, { destination: "REMOTE" });
    e.mostrado = true;
    grava(K.hist, historico);
    render();
    anuncio.textContent = "Mostrado para a mesa.";
  } catch (err) {
    OBR.notification.show("Não consegui mostrar para a mesa: " + (err && err.message ? err.message : err), "ERROR");
  }
}

// O que está na tela: o ser e, se for o caso, o token ligado a ele.
function emFoco() {
  if (aba === "selecao") {
    const sel = selecionados();
    if (sel.length === 1 && !trocando) { const m = metaDe(sel[0]), s = m && porId.get(m.ser); if (s) return { s, tok: sel[0] }; }
    return null;
  }
  if (aba === "seres" && serAberto && porId.has(serAberto)) return { s: porId.get(serAberto), tok: null };
  return null;
}
function origemDe(foco) { return nomeSer(foco.s) + (foco.tok ? " · " + nomeToken(foco.tok) : ""); }

function acao(b) {
  const a = b.dataset.acao, id = b.dataset.id;
  const foco = emFoco();
  const f = foco && foco.s.ficha;
  switch (a) {
    case "aba": aba = b.dataset.aba; grava(K.aba, aba); importando = false; telaTokens = false; render(); conteudo.scrollTop = 0; return;
    case "abrir-ser": aba = "seres"; serAberto = id; importando = false; render(); conteudo.scrollTop = 0; return;
    case "voltar": serAberto = null; render(); return;
    case "importar": importando = true; erroImport = ""; aba = "seres"; render(); return;
    case "importar-cancela": importando = false; erroImport = ""; render(); return;
    case "importar-ok": {
      const r = limpaImport($("textoImport").value);
      if (r.erro) { erroImport = r.erro; render(); return; }
      dados = r.dados;
      if (!grava(K.dados, dados)) OBR.notification.show("O navegador não deixou guardar: o bestiário vale só até fechar o Owlbear.", "WARNING");
      indexa(); importando = false; erroImport = ""; serAberto = null;
      OBR.notification.show("Bestiário importado: " + plural(dados.seres.length, "ser", "seres") + ".", "SUCCESS");
      render(); return;
    }
    case "ligar": {
      const ids = b.dataset.tok ? [b.dataset.tok] : ligandoVarios ? selecionados().map((t) => t.id) : selecionados().slice(0, 1).map((t) => t.id);
      if (ids.length) ligar(ids, id);
      return;
    }
    case "ligar-varios": ligandoVarios = true; trocando = false; buscaLigar = ""; render(); return;
    case "ligar-cancela": ligandoVarios = false; trocando = false; buscaLigar = ""; render(); return;
    case "trocar": trocando = true; buscaLigar = ""; render(); return;
    case "desligar": desligar(id ? [id] : selecionados().map((t) => t.id)); return;
    case "ajustar": ajustar(id ? [id] : selecionados().filter((t) => metaDe(t)).map((t) => t.id)); return;
    case "selecionar": OBR.player.select([id], true); return;
    case "mostrar": mostrar(historico[Number(b.dataset.n)]); return;
    case "mostrar-ultimo": mostrar(ultimo); return;
    case "fechar-ultimo": ultimo = null; render(); return;
    case "limpar-hist": historico = []; ultimo = null; grava(K.hist, historico); render(); return;
    case "tokens": telaTokens = true; envio = null; aba = "seres"; importando = false; render(); conteudo.scrollTop = 0; return;
    case "tokens-volta": telaTokens = false; envio = null; render(); return;
    case "tokens-escolher": { const i = $("arqTokens"); if (i) i.click(); return; }
  }
  if (!foco) return;
  const tok = foco.tok, m = tok && metaDe(tok);
  switch (a) {
    case "rolar-ataque": { const r = Motor.rolarAtaque(f, id, rnd); if (r) registra(r, origemDe(foco)); return; }
    case "rolar-teste-ataque": {
      const at = f.ataques.find((x) => x.id === id);
      if (at) registra(Motor.rolarTeste("Acerto · " + (at.nome || "ataque"), at.testeQtd, at.testeAlvo, rnd), origemDe(foco));
      return;
    }
    case "rolar-teste": { const t = f.testes.find((x) => x.id === id); if (t) registra(Motor.rolarTeste(t.nome, t.qtd, t.alvo, rnd), origemDe(foco)); return; }
    case "usar-acao": {
      const mc = f.mecanicas.find((x) => x.id === id);
      if (!mc) return;
      const r = Motor.rolarAcao(mc, rnd);
      if (mc.acaoModo !== "mostrar") {
        const br = f.barras.find((x) => x.id === mc.acaoBarra);
        if (!br) r.aplicado = "Não aplicado: escolha a barra na ficha do bestiário.";
        else if (!tok) r.aplicado = "Não aplicado: abra a ficha pelo token para mexer nas barras dele.";
        else {
          const antes = valorBarra(m, br);
          const depois = mc.acaoModo === "cura" ? Math.min(Math.max(br.max, antes), antes + r.total) : Math.max(0, antes - r.total);
          mudaToken(tok.id, (n) => { n.barras[br.id] = depois; });
          r.aplicado = (br.nome || "Barra") + ": " + antes + " → " + depois;
        }
      }
      registra(r, origemDe(foco));
      return;
    }
  }
  if (!tok) return;
  switch (a) {
    case "novo-encontro": mudaToken(tok.id, (n) => { n.barras = {}; n.estados = []; }); return;
    case "estado": {
      const nome = b.dataset.nome;
      mudaToken(tok.id, (n) => { n.estados = n.estados.includes(nome) ? n.estados.filter((x) => x !== nome) : n.estados.concat(nome); });
      return;
    }
    case "barra-delta": {
      const br = f.barras.find((x) => x.id === id);
      if (br) mudaToken(tok.id, (n) => { n.barras[id] = Math.max(0, Math.min(9999, valorBarra(m, br) + Number(b.dataset.d))); });
      return;
    }
    case "barra-dano": case "barra-cura": {
      const br = f.barras.find((x) => x.id === id);
      const inp = conteudo.querySelector('[data-valor="' + id + '"]');
      const v = inp && inp.value !== "" ? Math.round(Number(inp.value)) : NaN;
      if (!br || !Number.isFinite(v) || v <= 0) { if (inp) inp.focus(); return; }
      const antes = valorBarra(m, br), nome = br.nome || "Barra";
      let depois, texto;
      if (a === "barra-dano") {
        const efetivo = br.couraca && f.couraca > 0 ? Math.max(0, v - f.couraca) : v;
        depois = Math.max(0, antes - efetivo);
        texto = nome + ": " + antes + " → " + depois + (efetivo !== v ? " (dano " + v + ", a couraça segurou " + (v - efetivo) + ")" : " (−" + v + ")");
      } else {
        depois = Math.min(Math.max(br.max, antes), antes + v);
        texto = nome + ": " + antes + " → " + depois + " (+" + v + (depois - antes < v ? ", parou no máximo" : "") + ")";
      }
      mudaToken(tok.id, (n) => { n.barras[id] = depois; });
      registra({ tipo: "barra", titulo: a === "barra-dano" ? "Dano recebido" : "Cura", texto }, origemDe(foco));
      return;
    }
  }
}

// ---------- desenho ----------
const aviso = (t, cls) => h("p", { class: "aviso" + (cls ? " " + cls : ""), text: t });
const btn = (texto, acao, extra, cls) => h("button", Object.assign({ type: "button", class: cls || "bt", "data-acao": acao, text: texto }, extra || {}));
const secao = (titulo, ...filhos) => h("section", { class: "secao" }, h("h3", { text: titulo }), ...filhos);

function botaoDados(acao, id, grupos, bonus, pre, aria) {
  const b = h("button", { type: "button", class: "rolar", "data-acao": acao, "data-id": id, "aria-label": aria });
  for (const g of grupos.slice(0, 3)) b.append(iconeDado(g.faces));
  b.append(h("span", { text: (pre || "") + Motor.textoDados(grupos, bonus) }));
  return b;
}

function cabecalhoSer(s) {
  const linha = [s.id, s.apelido && s.nome ? s.apelido : null, s.tamanho || null, ocupa(s.quadrados)].filter(Boolean).join(" · ");
  const tags = h("div", { class: "tags" });
  tags.append(h("span", { class: "tag perigo p" + s.perigo, text: NOME_PERIGO[s.perigo] }));
  if (s.temperamento) tags.append(h("span", { class: "tag", text: s.temperamento }));
  if (s.raridade) tags.append(h("span", { class: "tag", text: s.raridade }));
  if (s.ficha.couraca > 0) tags.append(h("span", { class: "tag", text: "Couraça " + s.ficha.couraca }));
  return h("header", { class: "ser-cab" }, h("h2", { text: nomeSer(s) }), h("p", { class: "ser-linha", text: linha }), tags);
}

function montaFicha(s, tok) {
  const f = s.ficha, m = tok ? metaDe(tok) : null;
  const out = [cabecalhoSer(s)];
  if (tok) {
    const atual = quadradosDoToken(tok), alvo = tamanhoDe(m);
    const certo = atual != null && Math.abs(atual - alvo) < 0.05;
    const caixa = h("div", { class: "token-caixa" },
      h("p", { class: "token-nome" }, h("span", { text: "Token: " }), h("b", { text: nomeToken(tok) })),
      atual != null && !certo ? h("p", { class: "token-aviso", text: "Está com " + (Math.round(atual * 10) / 10) + "×" + (Math.round(atual * 10) / 10) + " no grid; este token ocupa " + ocupa(alvo) + "." }) : null,
      h("div", { class: "linha-bts" },
        atual != null && !certo ? btn("Ajustar para " + alvo + "×" + alvo, "ajustar", { "data-id": tok.id }, "bt forte") : null,
        f.barras.length || f.estados.length || (m && m.estados && m.estados.length) ? btn("Novo encontro", "novo-encontro", { title: "Enche as barras deste token e limpa os estados" }) : null,
        btn("Trocar ser", "trocar"),
        btn("Desligar", "desligar", { "data-id": tok.id })));
    out.push(caixa);
  } else {
    const sel = selecionados();
    if (cenaPronta && sel.length === 1) {
      const ms = metaDe(sel[0]);
      if (!ms || ms.ser !== s.id) out.push(h("div", { class: "linha-bts" }, btn("Ligar ao token selecionado (" + nomeToken(sel[0]) + ")", "ligar", { "data-id": s.id, "data-tok": sel[0].id }, "bt forte")));
    }
  }
  if (!temFicha(f)) out.push(aviso("A ficha técnica deste ser ainda está vazia no bestiário."));

  if (tok) {
    const est = h("div", { class: "estados" });
    const ativos = (m && m.estados) || [];
    for (const nome of [...Motor.ESTADOS, ...f.estadosExtra]) est.append(h("button", { type: "button", class: "chip", "aria-pressed": String(ativos.includes(nome)), "data-acao": "estado", "data-nome": nome, text: nome }));
    out.push(secao("Estados", est));
  }
  if (f.barras.length) {
    const lst = h("div", { class: "barras" });
    for (const b of f.barras) {
      const nome = b.nome || "Barra sem nome";
      if (!tok) { lst.append(h("div", { class: "barra-ref" }, h("span", { text: nome }), h("b", { text: String(b.max) }), b.couraca && f.couraca > 0 ? h("span", { class: "tag", text: "couraça " + f.couraca }) : null)); continue; }
      const v = valorBarra(m, b), pct = b.max > 0 ? Math.max(0, Math.min(100, (v / b.max) * 100)) : 0;
      const enche = h("div", { class: "enche" });
      enche.style.width = pct + "%"; enche.style.backgroundColor = b.cor;
      lst.append(h("div", { class: "barra" },
        h("div", { class: "barra-cab" }, h("span", { class: "barra-nome", text: nome }),
          b.couraca && f.couraca > 0 ? h("span", { class: "tag", title: "O botão Dano já desconta a couraça", text: "couraça " + f.couraca }) : null,
          h("span", { class: "barra-num", text: v + " / " + b.max })),
        h("div", { class: "trilho", role: "img", "aria-label": nome + ": " + v + " de " + b.max }, enche),
        h("div", { class: "barra-ctl" },
          btn("−1", "barra-delta", { "data-id": b.id, "data-d": "-1", "aria-label": "Tirar 1 de " + nome }, "mini"),
          btn("+1", "barra-delta", { "data-id": b.id, "data-d": "1", "aria-label": "Somar 1 em " + nome }, "mini"),
          h("input", { type: "number", inputmode: "numeric", min: "1", max: "9999", step: "1", placeholder: "valor", class: "valor", "data-valor": b.id, "data-foco": "valor|" + b.id, "aria-label": "Quanto de dano ou cura em " + nome, title: "Digite e aperte Enter para aplicar como dano" }),
          btn("Dano", "barra-dano", { "data-id": b.id }, "mini vermelho"),
          btn("Cura", "barra-cura", { "data-id": b.id }, "mini verde"))));
    }
    out.push(secao(tok ? "Barras deste token" : "Barras (valor cheio)", lst));
  }
  if (f.atributos.length) {
    const dl = h("dl", { class: "atributos" });
    for (const a of f.atributos) dl.append(h("div", null, h("dt", { text: a.nome || "—" }), h("dd", { text: a.valor || "—" })));
    out.push(secao("Atributos", dl));
  }
  if (f.ataques.length) {
    const lst = h("div", { class: "cartoes" });
    for (const a of f.ataques) {
      const afetam = [...new Set(f.mecanicas.filter((x) => x.tipo === "rolagem" && x.regras.some((r) => r.alvo === "todos" || r.alvo === a.id)).map((x) => x.nome || "Mecânica sem nome"))];
      const acoes = h("div", { class: "acoes" }, botaoDados("rolar-ataque", a.id, a.dados, a.bonus, "", "Rolar o dano de " + (a.nome || "ataque") + ": " + Motor.textoDados(a.dados, a.bonus)));
      if (a.testeQtd > 0) {
        const t = h("button", { type: "button", class: "rolar teste", "data-acao": "rolar-teste-ataque", "data-id": a.id, "aria-label": "Rolar o acerto de " + (a.nome || "ataque") });
        t.append(iconeDado(10), h("span", { text: "Acerto " + a.testeQtd + "d10 (" + a.testeAlvo + "+)" }));
        acoes.append(t);
      }
      lst.append(h("div", { class: "cartao" }, h("h4", { text: a.nome || "Ataque sem nome" }), a.desc ? h("p", { text: a.desc }) : null, acoes,
        afetam.length ? h("p", { class: "afeta", text: "Mexem neste ataque: " + afetam.join(", ") }) : null));
    }
    out.push(secao("Ataques", lst));
  }
  if (f.testes.length) {
    const lst = h("div", { class: "acoes" });
    for (const t of f.testes) {
      const bt = h("button", { type: "button", class: "rolar teste", "data-acao": "rolar-teste", "data-id": t.id, "aria-label": "Rolar " + (t.nome || "teste") });
      bt.append(iconeDado(10), h("span", { text: (t.nome || "Teste") + " · " + t.qtd + "d10 (" + t.alvo + "+)" }));
      lst.append(bt);
    }
    out.push(secao("Testes", lst));
  }
  if (f.mecanicas.length) {
    const lst = h("div", { class: "cartoes" });
    for (const mc of f.mecanicas) {
      const c = h("div", { class: "cartao" }, h("h4", { text: mc.nome || "Mecânica sem nome" }), mc.desc ? h("p", { text: mc.desc }) : null);
      if (mc.tipo === "rolagem" && mc.regras.length) {
        const ul = h("ul", { class: "regras" });
        for (const r of mc.regras) ul.append(h("li", { text: Motor.frase(r, f) }));
        c.append(ul);
      } else if (mc.tipo === "acao") {
        const br = f.barras.find((x) => x.id === mc.acaoBarra);
        const destino = mc.acaoModo !== "mostrar" && br ? (mc.acaoModo === "cura" ? " → cura " : " → dano em ") + (br.nome || "barra") : "";
        const bt = botaoDados("usar-acao", mc.id, mc.acaoDados, mc.acaoBonus, "Usar: ", "Usar " + (mc.nome || "mecânica") + destino);
        if (destino) bt.lastChild.textContent += destino;
        c.append(h("div", { class: "acoes" }, bt));
      }
      lst.append(c);
    }
    out.push(secao("Mecânicas únicas", lst));
  }
  if (f.tatica.trim()) out.push(secao("Como luta", h("p", { class: "texto", text: f.tatica })));
  const notas = [["Como é", s.como], ["Comportamento", s.comportamento], ["Notas", s.notas], ["Área", s.area]].filter((x) => x[1] && x[1].trim());
  if (notas.length) {
    const d = h("details", { class: "notas" }, h("summary", { text: "Notas do mestre" }));
    for (const [t, v] of notas) d.append(h("h4", { text: t }), h("p", { class: "texto", text: v }));
    out.push(d);
  }
  return out;
}

function sugestoes(toks) {
  const nomes = toks.map((t) => " " + norm(t.name) + " ");
  const out = [];
  for (const s of porId.values()) {
    const chaves = [s.id, s.nome, s.apelido].map(norm).filter((k) => k.length >= 3);
    if (chaves.some((k) => nomes.some((n) => n.includes(" " + k + " ") || (k.length >= 5 && n.includes(k))))) out.push(s);
  }
  return out.slice(0, 4);
}
function linhaSer(s, acaoNome, extra) {
  const b = h("button", Object.assign({ type: "button", class: "linha-ser", "data-acao": acaoNome, "data-id": s.id }, extra || {}));
  b.append(h("span", { class: "num", text: s.id }),
    h("span", { class: "ls-txt" }, h("b", { text: nomeSer(s) }), h("span", { text: [s.nome && s.apelido ? s.apelido : null, ocupa(s.quadrados), NOME_PERIGO[s.perigo]].filter(Boolean).join(" · ") })));
  if (temFicha(s.ficha)) b.append(h("span", { class: "tem-ficha", text: "ficha" }));
  return b;
}
function filtra(txt) {
  const q = norm(txt);
  const todos = [...porId.values()];
  if (!q) return todos;
  return todos.filter((s) => norm([s.id, s.nome, s.apelido, s.tipo, s.tamanho, s.area].join(" ")).includes(q));
}
function listaSeres(txt, acaoNome) {
  const lst = h("div", { class: "lista", id: acaoNome === "ligar" ? "listaLigar" : "listaSeres" });
  const r = filtra(txt);
  if (!r.length) lst.append(aviso("Nenhum ser com esse nome."));
  for (const s of r) lst.append(linhaSer(s, acaoNome));
  return lst;
}
function campoBusca(id, valor, rotulo) {
  return h("label", { class: "busca" }, h("span", { text: rotulo }),
    h("input", { type: "search", id, value: valor, placeholder: "Nome, apelido ou número", autocomplete: "off", spellcheck: "false", "data-foco": id }));
}

function telaLigar(toks) {
  const out = [];
  out.push(h("h2", { class: "tit", text: toks.length > 1 ? "Ligar " + toks.length + " tokens a um ser" : "Ligar este token a um ser" }));
  out.push(h("p", { class: "sub", text: toks.length > 1 ? toks.map(nomeToken).join(", ") : "Token: " + nomeToken(toks[0]) }));
  out.push(aviso("O token passa a abrir a ficha do ser e muda para o tamanho dele no grid.", "leve"));
  if (trocando || ligandoVarios) out.push(h("div", { class: "linha-bts" }, btn("Cancelar", "ligar-cancela")));
  const sug = sugestoes(toks);
  if (sug.length) {
    const box = h("div", { class: "lista" });
    for (const s of sug) box.append(linhaSer(s, "ligar"));
    out.push(secao("Parece ser", box));
  }
  out.push(campoBusca("buscaLigar", buscaLigar, "Procurar no bestiário"));
  out.push(listaSeres(buscaLigar, "ligar"));
  return out;
}

function resumoCena() {
  const ligados = itens.filter((i) => metaDe(i));
  if (!ligados.length) return [];
  const lst = h("div", { class: "lista" });
  for (const t of ligados) {
    const m = metaDe(t), s = porId.get(m.ser);
    const b = h("button", { type: "button", class: "linha-ser", "data-acao": "selecionar", "data-id": t.id });
    let vida = "";
    if (s && s.ficha.barras[0]) { const br = s.ficha.barras[0]; vida = (br.nome || "Barra") + " " + valorBarra(m, br) + "/" + br.max; }
    b.append(h("span", { class: "num", text: m.ser }), h("span", { class: "ls-txt" }, h("b", { text: nomeToken(t) }), h("span", { text: [s ? nomeSer(s) : "fora do bestiário", vida, (m.estados || []).join(", ")].filter(Boolean).join(" · ") })));
    lst.append(b);
  }
  return [secao("Tokens ligados nesta cena", lst)];
}

function abaSelecao() {
  if (!cenaPronta) return [aviso("Nenhuma cena aberta. Abra uma cena no Owlbear para ligar os tokens.")];
  const sel = selecionados();
  if (!selecaoIds.length) return [aviso("Selecione um token no mapa. Também dá para clicar com o botão direito no token e escolher “Ligar ao bestiário”."), ...resumoCena()];
  if (!sel.length) return [aviso("A seleção não tem nenhum token de imagem."), ...resumoCena()];
  if (sel.length > 1) {
    if (ligandoVarios) return telaLigar(sel);
    const lst = h("div", { class: "lista" });
    for (const t of sel) {
      const m = metaDe(t), s = m && porId.get(m.ser);
      const b = h("button", { type: "button", class: "linha-ser", "data-acao": "selecionar", "data-id": t.id });
      b.append(h("span", { class: "num", text: m ? m.ser : "—" }), h("span", { class: "ls-txt" }, h("b", { text: nomeToken(t) }), h("span", { text: s ? nomeSer(s) : m ? "fora do bestiário" : "sem ser ligado" })));
      lst.append(b);
    }
    return [h("h2", { class: "tit", text: sel.length + " tokens selecionados" }), aviso("Clique num token da lista para abrir a ficha dele.", "leve"),
      h("div", { class: "linha-bts" }, btn("Ligar todos a um ser", "ligar-varios", null, "bt forte"), sel.some((t) => metaDe(t)) ? btn("Ajustar o tamanho", "ajustar") : null), lst];
  }
  const tok = sel[0], m = metaDe(tok), s = m && porId.get(m.ser);
  if (!m || trocando) return telaLigar([tok]);
  if (!s) return [aviso("Este token está ligado a " + m.ser + ", que não está no bestiário importado. Importe de novo ou troque o ser."), h("div", { class: "linha-bts" }, btn("Trocar ser", "trocar"), btn("Desligar", "desligar", { "data-id": tok.id }))];
  return montaFicha(s, tok);
}

function telaImportar() {
  const out = [h("h2", { class: "tit", text: "Importar do bestiário" })];
  out.push(h("ol", { class: "passos" },
    h("li", { text: "Abra o Bestiário da Floresta de Umbra, na Visão do Mestre." }),
    h("li", { text: "Clique em “Exportar para o Owlbear” e depois em Copiar." }),
    h("li", { text: "Cole aqui embaixo e clique em Importar." })));
  if (dados) out.push(aviso("Agora: " + plural(dados.seres.length, "ser", "seres") + ", importado em " + new Date(dados.importadoEm).toLocaleString("pt-BR") + ". Importar de novo troca tudo pelo texto novo; os tokens continuam ligados.", "leve"));
  out.push(h("textarea", { id: "textoImport", rows: "7", spellcheck: "false", "aria-label": "Texto exportado do bestiário", placeholder: "Cole aqui o texto do bestiário" }));
  if (erroImport) out.push(h("p", { class: "erro", role: "alert", text: erroImport }));
  out.push(h("div", { class: "linha-bts" }, btn("Importar", "importar-ok", null, "bt forte"), dados ? btn("Cancelar", "importar-cancela") : null));
  out.push(aviso("O bestiário fica guardado só neste navegador, no computador do mestre. Nada dele vai para os jogadores.", "leve"));
  return out;
}

// ---------- enviar os tokens do bestiário para a biblioteca do Owlbear ----------
// Arquivo: "B04-1 Umbrafavo - Comum.webp"; um "[1x1]" no fim troca o tamanho daquele token (ex.: filhote).
const RX_ARQ = /^([A-Za-z]\d{2})-(\d+)(.*?)(?:\s*\[(\d+)x(\d+)\])?\.(webp|png|jpe?g|gif)$/i;
function telaEnvioTokens() {
  const out = [h("div", { class: "linha-bts" }, btn("← Todos os seres", "tokens-volta")), h("h2", { class: "tit", text: "Enviar tokens para o Owlbear" })];
  out.push(h("ol", { class: "passos" },
    h("li", { text: "Clique em “Escolher os tokens”." }),
    h("li", { text: "Abra a pasta D.I 2027 › OUTROS › OWLBEAR › Tokens do bestiário, aperte Ctrl+A e clique em Abrir." }),
    h("li", { text: "O Owlbear pergunta em que pasta da sua biblioteca guardar. Escolha uma (por exemplo, crie “Bestiário”)." })));
  out.push(aviso("Cada token já chega no tamanho do ser (grande 3×3, colossal 6×6) e, ao ser posto na cena, já fica ligado à ficha.", "leve"));
  const cx = h("input", { type: "checkbox", id: "tokNome" });
  cx.checked = tokNome;
  out.push(h("label", { class: "marca" }, cx, h("span", null, h("b", { text: "Pôr o nome do ser no nome do token" }),
    h("small", { text: "Desligado, o token se chama só pelo código (B04-1). O nome de um token pode aparecer para os jogadores em algumas extensões, como as de iniciativa." }))));
  const ocupado = envio && (envio.fase === "lendo" || envio.fase === "enviando");
  out.push(h("input", { type: "file", id: "arqTokens", multiple: true, accept: ".webp,.png,.jpg,.jpeg,.gif,image/*", hidden: true }));
  out.push(h("div", { class: "linha-bts" }, btn(ocupado ? "Enviando…" : "Escolher os tokens", "tokens-escolher", ocupado ? { disabled: true } : null, "bt forte")));
  if (envio) {
    const caixa = h("div", { class: "envio", role: "status" });
    if (envio.fase === "lendo") caixa.append(h("p", { text: "Preparando " + envio.prontos + " de " + envio.total + "…" }));
    if (envio.fase === "enviando") caixa.append(h("p", { text: "Escolha a pasta na janela do Owlbear. Os " + plural(envio.prontos, "token", "tokens") + " vão para a sua biblioteca de personagens." }));
    if (envio.fase === "pronto") caixa.append(h("p", { class: "ok", text: plural(envio.prontos, "token entregue", "tokens entregues") + " ao Owlbear. Se a janela de pasta ainda estiver aberta, escolha a pasta; depois eles aparecem na biblioteca de personagens." }));
    if (envio.fase === "erro") caixa.append(h("p", { class: "erro", text: envio.msg }));
    if (envio.avisos.length) {
      const ul = h("ul", { class: "linhas" });
      for (const a of envio.avisos.slice(0, 20)) ul.append(h("li", { text: a }));
      if (envio.avisos.length > 20) ul.append(h("li", { text: "e mais " + (envio.avisos.length - 20) + "." }));
      caixa.append(h("p", { text: plural(envio.avisos.length, "arquivo ficou de fora:", "arquivos ficaram de fora:") }), ul);
    }
    out.push(caixa);
  }
  return out;
}
async function enviaTokens(lista) {
  lista = [...lista];
  if (!lista.length) return;
  envio = { fase: "lendo", total: lista.length, prontos: 0, avisos: [] };
  render();
  const ups = [];
  for (const f of lista) {
    const m = f.name.match(RX_ARQ);
    if (!m) { envio.avisos.push(f.name + ": o nome não começa com o código do ser (ex.: B04-1)"); continue; }
    const id = m[1].toUpperCase(), v = m[2], meio = (m[3] || "").trim();
    const s = porId.get(id);
    const rotulo = meio.includes(" - ") ? meio.slice(meio.lastIndexOf(" - ") + 3).trim() : "";
    let w = 0, ht = 0;
    try { const bmp = await createImageBitmap(f); w = bmp.width; ht = bmp.height; if (bmp.close) bmp.close(); }
    catch (e) { envio.avisos.push(f.name + ": não consegui abrir a imagem"); continue; }
    const pedido = m[4] ? Number(m[4]) : 0;
    const n = pedido >= 1 && pedido <= 50 ? pedido : s ? s.quadrados : 1;
    if (!s) envio.avisos.push(f.name + ": " + id + " não está no bestiário importado (foi com " + n + "×" + n + ")");
    const nome = id + "-" + v + (tokNome && s ? " · " + nomeSer(s) + (rotulo ? " · " + rotulo : "") : "");
    const bytes = await f.arrayBuffer();
    const arq = new File([bytes], f.name, { type: f.type || "image/webp" });
    ups.push(sdk.buildImageUpload(arq).name(nome).dpi(Math.max(w, ht) / n).offset({ x: w / 2, y: ht / 2 }).build());
    envio.prontos++;
    if (envio.prontos % 10 === 0) render();
  }
  if (!ups.length) { envio.fase = "erro"; envio.msg = "Nenhum arquivo deu para enviar."; render(); return; }
  envio.fase = "enviando";
  render();
  try {
    await OBR.assets.uploadImages(ups, "CHARACTER");
    envio.fase = "pronto";
  } catch (e) {
    const t = String((e && e.message) || e);
    // O Owlbear espera você escolher a pasta; o kit desiste de esperar em 5 s, mas o envio continua.
    if (/took longer than/.test(t)) envio.fase = "pronto";
    else { envio.fase = "erro"; envio.msg = "O Owlbear recusou o envio: " + t; }
  }
  render();
}

function abaSeres() {
  if (importando || !dados) return telaImportar();
  if (telaTokens) return telaEnvioTokens();
  if (serAberto && porId.has(serAberto)) return [h("div", { class: "linha-bts" }, btn("← Todos os seres", "voltar")), ...montaFicha(porId.get(serAberto), null)];
  return [h("div", { class: "linha-bts" }, btn("Enviar tokens para o Owlbear", "tokens")), campoBusca("busca", busca, "Buscar"), listaSeres(busca, "abrir-ser")];
}

function montaEntrada(e, n) {
  const box = h("div", { class: "res" });
  box.append(h("div", { class: "res-cab" }, h("span", { class: "res-tit", text: e.titulo }), h("span", { class: "res-hora", text: e.hora || "" })));
  if (e.origem) box.append(h("p", { class: "res-origem", text: e.origem }));
  if (e.dados && e.dados.length) {
    const lst = h("div", { class: "dados" });
    for (const d of e.dados) {
      const cls = ["dado"];
      if (e.tipo === "teste") cls.push(d.sucesso ? "sucesso" : "falhou");
      else if (d.valor === d.faces) cls.push("max");
      else if (d.valor === 1) cls.push("min");
      const chip = h("span", { class: cls.join(" "), title: "d" + d.faces + (d.origem === "explosao" ? ", explodiu" : d.origem === "extra" ? ", dado extra" : "") + (d.antes != null ? ", rolado de novo (antes tirou " + d.antes + ")" : "") });
      chip.append(iconeDado(d.faces));
      if (d.antes != null) chip.append(h("s", { text: String(d.antes) }), h("span", { "aria-hidden": "true", text: "→" }));
      chip.append(h("b", { text: (d.sinal === -1 ? "−" : "") + d.valor }));
      lst.append(chip);
    }
    box.append(lst);
  }
  const linhas = h("ul", { class: "linhas" });
  if (e.bonus) linhas.append(h("li", { text: "Bônus fixo: " + (e.bonus > 0 ? "+" : "−") + Math.abs(e.bonus) }));
  for (const a of e.ajustes || []) linhas.append(h("li", { text: a.nome + ": " + (a.valor > 0 ? "+" : "−") + Math.abs(a.valor) + " (" + a.motivo + ")" }));
  for (const x of e.notas || []) linhas.append(h("li", { class: "nota", text: x.nome + ": " + x.texto + " (" + x.motivo + ")" }));
  if (e.aplicado) linhas.append(h("li", { class: "nota", text: e.aplicado }));
  if (e.tipo === "barra") linhas.append(h("li", { text: e.texto }));
  if (linhas.children.length) box.append(linhas);
  if (e.tipo !== "barra") {
    const total = e.tipo === "teste"
      ? h("p", { class: "res-total" }, h("b", { text: String(e.sucessos) }), h("span", { text: (e.sucessos === 1 ? "sucesso" : "sucessos") + " · " + e.rotulo + " (" + e.alvo + "+)" }))
      : h("p", { class: "res-total" }, h("b", { text: String(e.total) }), h("span", { text: e.tipo === "ataque" ? "de dano" + (e.mult > 1 ? " (dobrado)" : "") : "no total" }));
    box.append(h("div", { class: "res-fim" }, total, e.mostrado ? h("p", { class: "mostrado", text: "Mostrado à mesa ✓" })
      : btn("Mostrar para a mesa", n == null ? "mostrar-ultimo" : "mostrar", n == null ? null : { "data-n": String(n) }, "bt mesa")));
  }
  return box;
}

function abaRolagens() {
  const out = [];
  out.push(h("form", { class: "livre", id: "formLivre" },
    h("label", { for: "exprLivre", text: "Rolar livre" }),
    h("div", { class: "livre-linha" },
      h("input", { type: "text", id: "exprLivre", value: livreExpr, placeholder: "ex.: 2d6+1", autocomplete: "off", spellcheck: "false", maxlength: "60", "data-foco": "exprLivre" }),
      h("button", { type: "submit", class: "bt forte", text: "Rolar" }))));
  if (livreErro) out.push(h("p", { class: "erro", role: "alert", text: livreErro }));
  if (!historico.length) out.push(aviso("Ainda não houve rolagem. Clique num dado de uma ficha, ou role livre aqui em cima."));
  else {
    out.push(h("div", { class: "linha-bts" }, btn("Limpar rolagens", "limpar-hist")));
    historico.forEach((e, i) => out.push(montaEntrada(e, i)));
  }
  out.push(aviso("A mesa só vê o que você mandar com “Mostrar para a mesa”, e nunca o nome do ser.", "leve"));
  return out;
}

function chaveDe(el) {
  if (!el || !el.dataset) return null;
  if (el.dataset.foco) return "f:" + el.dataset.foco;
  if (el.dataset.acao) return "a:" + el.dataset.acao + "|" + (el.dataset.id || "") + "|" + (el.dataset.nome || "") + "|" + (el.dataset.n || "") + "|" + (el.dataset.d || "");
  return null;
}
function acha(k) {
  for (const el of document.querySelectorAll("[data-foco],[data-acao]")) if (chaveDe(el) === k) return el;
  return null;
}

function render() {
  if (papel !== "GM") return;
  const ativo = document.activeElement, k = chaveDe(ativo);
  const ini = ativo && "selectionStart" in ativo ? (() => { try { return [ativo.selectionStart, ativo.selectionEnd]; } catch (e) { return null; } })() : null;
  const valorDigitado = ativo && ativo.dataset && ativo.dataset.valor ? ativo.value : null;
  for (const b of document.querySelectorAll("[data-aba]")) b.setAttribute("aria-selected", String(b.dataset.aba === aba && !importando));
  $("btImportar").setAttribute("aria-pressed", String(importando));
  const n = selecionados().length;
  $("contaSel").textContent = n ? String(n) : "";
  conteudo.replaceChildren(...(aba === "selecao" ? abaSelecao() : aba === "rolagens" ? abaRolagens() : abaSeres()));
  bandeja.replaceChildren(...(ultimo && aba !== "rolagens" ? [montaEntrada(ultimo, null), btn("×", "fechar-ultimo", { "aria-label": "Fechar o resultado", title: "Fechar" }, "fecha")] : []));
  bandeja.hidden = !(ultimo && aba !== "rolagens");
  if (k) {
    const el = acha(k);
    if (el) {
      if (valorDigitado != null) el.value = valorDigitado;
      el.focus({ preventScroll: true });
      if (ini) try { el.setSelectionRange(ini[0], ini[1]); } catch (e) { /* number inputs */ }
    }
  }
}

function renderJogador() {
  document.body.classList.add("jogador");
  const lista = ler(K.mesa, []);
  const out = [h("h2", { class: "tit", text: "Rolagens do mestre" })];
  if (!lista.length) out.push(aviso("Quando o mestre mostrar uma rolagem para a mesa, ela aparece aqui e num aviso na tela."));
  for (const r of lista) out.push(h("div", { class: "res" }, h("div", { class: "res-cab" }, h("span", { class: "res-tit", text: r.texto }), h("span", { class: "res-hora", text: r.hora || "" }))));
  conteudo.replaceChildren(...out);
  bandeja.hidden = true;
}

// ---------- eventos ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-acao]");
  if (b && !b.disabled) acao(b);
});
conteudo.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "busca") { busca = t.value; const l = $("listaSeres"); if (l) l.replaceWith(listaSeres(busca, "abrir-ser")); }
  if (t.id === "buscaLigar") { buscaLigar = t.value; const l = $("listaLigar"); if (l) l.replaceWith(listaSeres(buscaLigar, "ligar")); }
  if (t.id === "exprLivre") livreExpr = t.value;
});
conteudo.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.dataset && e.target.dataset.valor) {
    e.preventDefault();
    acao({ dataset: { acao: "barra-dano", id: e.target.dataset.valor } });
  }
});
conteudo.addEventListener("change", (e) => {
  if (e.target.id === "arqTokens") { const fs = e.target.files; if (fs && fs.length) enviaTokens(fs); e.target.value = ""; }
  if (e.target.id === "tokNome") { tokNome = e.target.checked; grava(K.tokNome, tokNome); }
});
conteudo.addEventListener("submit", (e) => {
  if (e.target.id !== "formLivre") return;
  e.preventDefault();
  const r = Motor.rolarLivre(livreExpr, rnd);
  if (!r) { livreErro = "Não entendi. Escreva como 2d6, 1d20+3 ou 3d4-1."; render(); return; }
  livreErro = "";
  registra(r, "Rolagem livre");
});

function mesmaLista(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }
function recebeItens(lista) {
  itens = lista.filter((i) => i.type === "IMAGE");
  const nova = JSON.stringify(itens.map((i) => [i.id, i.name, i.layer, i.metadata && i.metadata[META], i.scale, i.image && i.image.width, i.grid && i.grid.dpi]));
  if (nova === assinatura) return;
  assinatura = nova;
  render();
}

OBR.onReady(async () => {
  papel = await OBR.player.getRole();
  if (papel !== "GM") {
    renderJogador();
    window.addEventListener("storage", (e) => { if (e.key === K.mesa) renderJogador(); });
    return;
  }
  document.body.classList.add("mestre");
  indexa();
  const pedido = ler(K.abrir, 0);
  if (Date.now() - pedido < 10000) { aba = "selecao"; grava(K.abrir, 0); }
  else { const a = ler(K.aba, "seres"); aba = ["selecao", "seres", "rolagens"].includes(a) ? a : "seres"; }
  if (!dados) { aba = "seres"; importando = true; }
  window.addEventListener("storage", (e) => {
    if (e.key === K.abrir && ler(K.abrir, 0)) { aba = "selecao"; trocando = false; ligandoVarios = false; importando = false; grava(K.abrir, 0); render(); }
    if (e.key === K.dados) { dados = ler(K.dados, null); indexa(); render(); }
  });
  OBR.player.onChange((p) => {
    const nova = (p && p.selection) || [];
    if (mesmaLista(nova, selecaoIds)) return;
    selecaoIds = nova; trocando = false; ligandoVarios = false; buscaLigar = "";
    render();
  });
  selecaoIds = (await OBR.player.getSelection()) || [];
  const ligaCena = async (pronta) => {
    cenaPronta = pronta;
    if (pronta) { try { recebeItens(await OBR.scene.items.getItems()); } catch (e) { itens = []; } }
    else itens = [];
    assinatura = "";
    render();
  };
  OBR.scene.onReadyChange(ligaCena);
  OBR.scene.items.onChange((lista) => { if (cenaPronta) recebeItens(lista); });
  await ligaCena(await OBR.scene.isReady());
});
