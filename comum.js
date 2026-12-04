// Peças que o painel (index.html) e o fundo (background.html) usam juntos.
import "./motor.js";
const Motor = window.Motor;

export const ID = "di.bestiario";
export const META = ID + "/metadata"; // o que fica guardado em cada token: { ser, barras: {id: valor}, estados: [], quadrados }
export const SOLTO = ID + "/solto"; // o mestre desligou este token: não ligar sozinho de novo
// Nome dos tokens enviados pela extensão: "B04-1" ou "B04-1 · Umbrafavo · Comum". O token que chega com esse nome se liga sozinho.
export const NOME_TOKEN = /^([A-Z]\d{2})-\d+(?: ·|$)/;
export const CANAL = ID + "/mesa"; // rolagens que o mestre mostra para a mesa
export const K = {
  dados: ID + "/dados", // o bestiário importado (só no navegador do mestre)
  hist: ID + "/historico", // as últimas rolagens do mestre
  mesa: ID + "/recebidas", // as rolagens que a mesa recebeu
  abrir: ID + "/abrir", // o menu do token pediu para abrir o painel na aba Seleção
  aba: ID + "/aba",
  tokNome: ID + "/token-com-nome",
};
export const NOME_PERIGO = { 0: "Sem perigo", 1: "Moderado", 2: "Perigo", 3: "Mortal" };

export function ler(k, pad) {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : pad; } catch (e) { return pad; }
}
export function grava(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
}

export function rnd(f) {
  const lim = Math.floor(4294967296 / f) * f, a = new Uint32Array(1);
  let x;
  do { crypto.getRandomValues(a); x = a[0]; } while (x >= lim);
  return (x % f) + 1;
}

export function h(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of filhos.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

const FORMAS = {
  2: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/>',
  3: '<path d="M12 4.5c.6 0 1.1.3 1.4.8l6.6 11.4c.6 1.1-.2 2.3-1.4 2.3H5.4c-1.2 0-2-1.2-1.4-2.3l6.6-11.4c.3-.5.8-.8 1.4-.8z"/><circle cx="12" cy="13.5" r="1.6"/>',
  4: '<path d="M12 3.2L21 19.5H3z"/>',
  6: '<rect x="4" y="4" width="16" height="16" rx="2.5"/>',
  8: '<path d="M12 2.5L21 12 12 21.5 3 12z"/><path d="M3 12h18"/>',
  10: '<path d="M12 2.5L21 10.5 12 21.5 3 10.5z"/><path d="M3 10.5l9 3.5 9-3.5M12 14v7.5"/>',
  12: '<path d="M12 2.5l9.5 6.9-3.6 11.1H6.1L2.5 9.4z"/><path d="M12 7.5l4.3 3.1-1.6 4.9H9.3l-1.6-4.9z"/>',
  20: '<path d="M12 2.2l8.6 5v9.8L12 21.8l-8.6-4.8V7.2z"/><path d="M12 6.8l5 8.4H7z"/>',
};
export function iconeDado(faces) {
  const s = document.createElement("span");
  s.className = "ic";
  s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">' + (FORMAS[faces] || '<circle cx="12" cy="12" r="9"/>') + "</svg>";
  return s;
}

// O texto que aparece para a mesa. Nunca leva o nome do ser: os jogadores não recebem o nome da espécie.
export function textoMesa(e) {
  const dados = (e.dados || []).map((d) => (d.sinal === -1 ? "−" : "") + d.valor).join(" + ");
  const notas = (e.notas || []).map((n) => n.texto).filter((t) => t && !/^rolou mais/.test(t) && t !== "o dano dobra");
  if (e.mult > 1) notas.unshift("dano dobrado");
  let t;
  if (e.tipo === "teste") t = e.titulo + ": " + e.sucessos + (e.sucessos === 1 ? " sucesso" : " sucessos") + ", " + e.rotulo + (dados ? " (" + dados + ")" : "");
  else if (e.tipo === "ataque") t = e.titulo + ": " + e.total + " de dano" + (dados ? " (" + dados + ")" : "");
  else t = e.titulo + ": " + e.total + (dados ? " (" + dados + ")" : "");
  if (notas.length) t += ". " + notas.join("; ");
  return t.length > 180 ? t.slice(0, 177) + "…" : t;
}

// Confere o texto que o bestiário exporta antes de guardar.
export function limpaImport(txt) {
  const ruim = { erro: "Esse texto não é o que o bestiário exporta. No bestiário, clique em “Exportar para o Owlbear”, depois em Copiar, e cole aqui." };
  let o;
  try { o = JSON.parse(String(txt || "").trim()); } catch (e) { return ruim; }
  if (!o || o.formato !== "di-bestiario" || !Array.isArray(o.seres)) return ruim;
  const s = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  const seres = [], vistos = new Set();
  for (const x of o.seres.slice(0, 1000)) {
    if (!x || typeof x !== "object" || typeof x.id !== "string" || !/^[A-Za-z0-9_-]{1,20}$/.test(x.id) || vistos.has(x.id)) continue;
    vistos.add(x.id);
    const q = Math.round(Number(x.quadrados)), p = Number(x.perigo);
    seres.push({
      id: x.id, nome: s(x.nome, 80).trim(), apelido: s(x.apelido, 80), tipo: s(x.tipo, 30), tamanho: s(x.tamanho, 20),
      quadrados: q >= 1 && q <= 50 ? q : 1, perigo: [0, 1, 2, 3].includes(p) ? p : 0,
      temperamento: s(x.temperamento, 30), raridade: s(x.raridade, 40), area: s(x.area, 80),
      como: s(x.como, 4000), comportamento: s(x.comportamento, 4000), notas: s(x.notas, 8000),
      ficha: Motor.limpaFicha(x.ficha),
    });
  }
  if (!seres.length) return { erro: "Não achei nenhum ser nesse texto." };
  return { dados: { geradoEm: s(o.geradoEm, 40), importadoEm: new Date().toISOString(), seres } };
}

// Tamanho do token no grid. Uma imagem ocupa (largura ÷ dpi da imagem) quadrados, vezes a escala.
export function quadradosDoToken(it) {
  const w = it.image && it.image.width, ht = it.image && it.image.height, dpi = it.grid && it.grid.dpi;
  if (!w || !ht || !dpi) return null;
  return Math.max(w * Math.abs(it.scale.x), ht * Math.abs(it.scale.y)) / dpi;
}
export function escalaPara(it, n) {
  const w = it.image && it.image.width, ht = it.image && it.image.height, dpi = it.grid && it.grid.dpi;
  if (!w || !ht || !dpi) return null;
  const e = (n * dpi) / Math.max(w, ht);
  return { x: (it.scale.x < 0 ? -1 : 1) * e, y: (it.scale.y < 0 ? -1 : 1) * e };
}
