// Peças que o fundo, o menu do token e o painel usam juntos.

export const ID = "di.luz";
export const K_LUZ = ID + "/luz"; // a luz de um item (metadado compartilhado do item)
export const K_AMB = ID + "/ambiente"; // o ambiente da cena (metadado compartilhado da cena)
export const K_EFEITO = ID + "/efeito"; // marca o efeito local que a extensão cria
export const K_DF = "rodeo.owlbear.dynamic-fog/light"; // a luz do Dynamic Fog (para sincronizar a névoa)
export const K_LOCAL = ID + "/local"; // ajustes só deste navegador (localStorage)
export const K_ESTADO = ID + "/estado"; // o que o fundo está fazendo, para o diagnóstico do painel

// ---------- Luzes ----------
// raio e forte em quadrados; cone e direcao em graus; intensidade, brilho, forca e velocidade sem unidade.
export const LUZ_PADRAO = {
  preset: "tocha",
  ligada: true,
  cor: "#ffad5c",
  intensidade: 1.1,
  raio: 6,
  forte: 2,
  brilho: 0.5,
  animacao: "fogo",
  forca: 0.35,
  velocidade: 1,
  cone: 360,
  direcao: 0,
  sombras: true,
  suave: true,
  nevoa: "nao", // "nao" | "PRIMARY" (personagem: revela a névoa) | "SECONDARY" (objeto: aparece quando alguém vê)
};

export const PRESETS_LUZ = {
  tocha: { nome: "Tocha", cor: "#ffad5c", intensidade: 1.1, raio: 6, forte: 2, brilho: 0.5, animacao: "fogo", forca: 0.35, velocidade: 1, cone: 360 },
  vela: { nome: "Vela", cor: "#ffc27a", intensidade: 0.9, raio: 2.5, forte: 0.5, brilho: 0.6, animacao: "fogo", forca: 0.25, velocidade: 1.3, cone: 360 },
  lampiao: { nome: "Lampião", cor: "#ffd49a", intensidade: 1, raio: 8, forte: 3.5, brilho: 0.3, animacao: "fogo", forca: 0.08, velocidade: 0.6, cone: 360 },
  fogueira: { nome: "Fogueira", cor: "#ff8a3d", intensidade: 1.3, raio: 10, forte: 3, brilho: 0.8, animacao: "fogo", forca: 0.45, velocidade: 0.8, cone: 360 },
  magia: { nome: "Magia", cor: "#7fb2ff", intensidade: 1.1, raio: 5, forte: 1.8, brilho: 0.6, animacao: "pulsar", forca: 0.3, velocidade: 0.6, cone: 360 },
  luar: { nome: "Luar", cor: "#b8c8ff", intensidade: 0.6, raio: 12, forte: 7, brilho: 0, animacao: "nenhuma", forca: 0, velocidade: 1, cone: 360 },
  combustao: { nome: "Combustão", cor: "#ff3b1a", intensidade: 1.6, raio: 14, forte: 3.5, brilho: 1, animacao: "fogo", forca: 0.5, velocidade: 0.7, cone: 360 },
  brasa: { nome: "Brasa", cor: "#ff5a1f", intensidade: 0.8, raio: 3, forte: 0.5, brilho: 0.5, animacao: "pulsar", forca: 0.35, velocidade: 0.35, cone: 360 },
  lanterna: { nome: "Lanterna", cor: "#fff1d6", intensidade: 1.2, raio: 9, forte: 4.5, brilho: 0.2, animacao: "nenhuma", forca: 0, velocidade: 1, cone: 60 },
  alarme: { nome: "Alarme", cor: "#ff2020", intensidade: 1.2, raio: 7, forte: 2.8, brilho: 0.4, animacao: "piscar", forca: 0.9, velocidade: 1.5, cone: 360 },
  falhando: { nome: "Lâmpada falhando", cor: "#e8f0ff", intensidade: 1, raio: 6, forte: 3, brilho: 0.3, animacao: "falhando", forca: 0.85, velocidade: 1, cone: 360 },
};

export const ANIMACOES = { nenhuma: "Nenhuma", fogo: "Tremular (fogo)", pulsar: "Pulsar", piscar: "Piscar", falhando: "Falhando" };

// ---------- Ambiente ----------
// nivel: 0 = breu, 1 = dia claro. cor: o tom da luz do ambiente (só o tom; o nível dá o brilho).
export const AMB_PADRAO = { preset: "dia", cor: "#ffffff", nivel: 1, transicao: 3, dfLuzes: true, qualidade: "alta", ganho: 1 };

// ---------- Ciclo do dia ----------
// O dia passa pelas fases em ordem e volta ao começo. Cada fase fica parada um pouco e depois vira a próxima devagar.
// estado: "parado" | "rodando" | "pausado". ancora: o instante (ms) em que o dia começou. pausa: onde parou (0 a 1).
export const FASES_PADRAO = ["dia", "nublado", "entardecer", "noite", "semlua"];
export const CICLO_PADRAO = { estado: "parado", fases: FASES_PADRAO, minutos: 15, ancora: 0, pausa: 0 };
const PARADA = 0.4; // fração de cada fase em que ela fica parada antes de começar a virar a próxima

export const PRESETS_AMB = {
  dia: { nome: "Dia", cor: "#ffffff", nivel: 1 },
  nublado: { nome: "Nublado", cor: "#d8dde6", nivel: 0.78 },
  entardecer: { nome: "Entardecer", cor: "#ffb27a", nivel: 0.62 },
  outono: { nome: "Outono (zona 2)", cor: "#ff9a4a", nivel: 0.5 },
  crepusculo: { nome: "Crepúsculo", cor: "#8a7bb0", nivel: 0.4 },
  noite: { nome: "Noite", cor: "#7f95c9", nivel: 0.22 },
  semlua: { nome: "Noite sem lua", cor: "#5c6f9e", nivel: 0.1 },
  breu: { nome: "Breu", cor: "#404a66", nivel: 0.025 },
  sangue: { nome: "Lua de sangue", cor: "#c25a5a", nivel: 0.26 },
};

// ---------- Utilidades ----------
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const num = (v, pad) => (typeof v === "number" && isFinite(v) ? v : pad);

export function hexParaRgb(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(h || "").trim());
  if (!m) return [1, 1, 1];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Cor do ambiente: o tom vem da cor, o brilho vem do nível (a cor é normalizada para luminância 1).
export function corAmbiente(amb) {
  const c = hexParaRgb(amb.cor);
  const lum = Math.max(0.05, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  const n = clamp(num(amb.nivel, 1), 0, 1);
  return c.map((v) => clamp((v / lum) * n, 0, 1));
}

export function normalizaLuz(c) {
  const o = Object.assign({}, LUZ_PADRAO, c && typeof c === "object" ? c : {});
  o.ligada = o.ligada !== false;
  o.intensidade = clamp(num(o.intensidade, 1), 0, 3);
  o.raio = clamp(num(o.raio, 6), 0.5, 60);
  o.forte = clamp(num(o.forte, 2), 0, o.raio);
  o.brilho = clamp(num(o.brilho, 0.5), 0, 2);
  o.forca = clamp(num(o.forca, 0.3), 0, 1);
  o.velocidade = clamp(num(o.velocidade, 1), 0.05, 5);
  o.cone = clamp(num(o.cone, 360), 5, 360);
  o.direcao = num(o.direcao, 0);
  if (!(o.animacao in ANIMACOES)) o.animacao = "nenhuma";
  if (!["nao", "PRIMARY", "SECONDARY"].includes(o.nevoa)) o.nevoa = "nao";
  o.sombras = o.sombras !== false;
  o.suave = o.suave !== false;
  return o;
}

export function normalizaCiclo(c) {
  const o = Object.assign({}, CICLO_PADRAO, c && typeof c === "object" ? c : {});
  if (!["parado", "rodando", "pausado"].includes(o.estado)) o.estado = "parado";
  o.fases = Array.isArray(o.fases) ? o.fases.filter((f) => f in PRESETS_AMB) : FASES_PADRAO.slice();
  if (o.fases.length < 2) o.fases = FASES_PADRAO.slice();
  o.minutos = clamp(num(o.minutos, 15), 0.5, 240);
  o.ancora = num(o.ancora, 0);
  o.pausa = clamp(num(o.pausa, 0), 0, 1);
  return o;
}

// Em que ponto do dia (0 a 1) o ciclo está agora.
export function fracaoCiclo(c, agora) {
  if (c.estado === "rodando") {
    const f = (agora - c.ancora) / (c.minutos * 60000);
    return f - Math.floor(f);
  }
  return c.pausa;
}

// A luz do ambiente neste ponto do dia, e em que fase ele está.
export function ambienteDoCiclo(c, agora) {
  const n = c.fases.length;
  const fr = fracaoCiclo(c, agora);
  const pos = fr * n;
  const k = Math.min(n - 1, Math.floor(pos));
  const u = pos - k;
  const w0 = u < PARADA ? 0 : (u - PARADA) / (1 - PARADA);
  const w = w0 * w0 * (3 - 2 * w0);
  const a = corAmbiente(PRESETS_AMB[c.fases[k]]);
  const b = corAmbiente(PRESETS_AMB[c.fases[(k + 1) % n]]);
  return { rgb: a.map((v, i) => v + (b[i] - v) * w), fase: c.fases[k], proxima: c.fases[(k + 1) % n], mistura: w, fracao: fr };
}

// Onde a âncora precisa estar para o dia estar agora na fração fr.
export function ancoraPara(fr, minutos, agora) {
  return agora - fr * minutos * 60000;
}

export function normalizaAmb(a) {
  const o = Object.assign({}, AMB_PADRAO, a && typeof a === "object" ? a : {});
  o.ciclo = normalizaCiclo(o.ciclo);
  o.nivel = clamp(num(o.nivel, 1), 0, 1);
  o.transicao = clamp(num(o.transicao, 3), 0, 30);
  o.ganho = clamp(num(o.ganho, 1), 0, 3);
  o.dfLuzes = o.dfLuzes !== false;
  if (!["alta", "media", "baixa"].includes(o.qualidade)) o.qualidade = "alta";
  return o;
}

// A luz do Dynamic Fog que corresponde à luz da Luz DI (para a névoa abrir do mesmo tamanho).
export function luzDynamicFog(cfg, dpi) {
  const cone = cfg.cone >= 360 ? 360 : cfg.cone;
  return {
    attenuationRadius: cfg.raio * dpi,
    sourceRadius: 25,
    falloff: cfg.raio > 0 ? clamp(1.5 * (1 - cfg.forte / cfg.raio), 0.2, 1.5) : 1,
    innerAngle: cone >= 360 ? 360 : Math.max(1, cone - 10),
    outerAngle: cone,
    lightType: cfg.nevoa === "SECONDARY" ? "SECONDARY" : "PRIMARY",
    rotation: cfg.direcao || 0,
  };
}

// rastro: a luz acompanha o arraste (experimental, desligado). limiteMapa: efeitos só dentro do retângulo do mapa.
export const LOCAL_PADRAO = { ligado: true, mestreClaro: 0.25, qualidade: "auto", camada: "ATTACHMENT", rastro: false, limiteMapa: false, depurar: false };

export function lerLocal() {
  try {
    const v = JSON.parse(localStorage.getItem(K_LOCAL) || "{}");
    return Object.assign({}, LOCAL_PADRAO, v);
  } catch (e) {
    return Object.assign({}, LOCAL_PADRAO);
  }
}
export function gravaLocal(v) {
  try {
    localStorage.setItem(K_LOCAL, JSON.stringify(v));
  } catch (e) {}
}
