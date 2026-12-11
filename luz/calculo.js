// A parte que só faz contas (sem Owlbear): transforma tokens em luzes, desenhos e paredes em segmentos,
// escolhe as paredes de cada luz e monta o que o efeito precisa. Dá para testar fora do Owlbear.
import { K_LUZ, K_DF, normalizaLuz, normalizaAmb, hexParaRgb, corAmbiente, clamp, num } from "./nucleo.js?v=3";
import { ANIM, MAX_LUZES, gerarShader, montarUniforms, chaveEstrutura } from "./shader.js?v=3";

const RAD = Math.PI / 180;

// ---------- Paredes ----------

export function transformaPonto(item, p) {
  const sx = num(item.scale && item.scale.x, 1);
  const sy = num(item.scale && item.scale.y, 1);
  const r = num(item.rotation, 0) * RAD;
  const x = p.x * sx;
  const y = p.y * sy;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: item.position.x + x * c - y * s, y: item.position.y + x * s + y * c };
}

// Douglas-Peucker: tira os pontos que quase não mudam o desenho (curvas viram poucas retas).
function simplifica(pts, tol) {
  if (pts.length < 3) return pts;
  const manter = new Uint8Array(pts.length);
  manter[0] = manter[pts.length - 1] = 1;
  const pilha = [[0, pts.length - 1]];
  while (pilha.length) {
    const [a, b] = pilha.pop();
    const A = pts[a];
    const B = pts[b];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const L = Math.hypot(dx, dy) || 1e-9;
    let maior = -1;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i].x - A.x) * dy - (pts[i].y - A.y) * dx) / L;
      if (d > maior) {
        maior = d;
        idx = i;
      }
    }
    if (maior > tol) {
      manter[idx] = 1;
      pilha.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => manter[i]);
}

function poliParaSegs(out, pts, tol) {
  const s = simplifica(pts, tol);
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i];
    const b = s[i + 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 0.5) out.push([a.x, a.y, b.x, b.y]);
  }
}

// As paredes que o Dynamic Fog cria (itens locais do tipo WALL), em coordenadas do mundo.
export function segmentosDeParedes(walls, tol = 8) {
  const out = [];
  for (const w of walls) {
    if (!w || !Array.isArray(w.points) || w.points.length < 2 || w.blocking === false) continue;
    poliParaSegs(out, w.points.map((p) => transformaPonto(w, p)), tol);
  }
  return out;
}

// Plano B: se não der para ler as paredes do Dynamic Fog, usa os desenhos de névoa da cena (sem portas).
export function segmentosDeDesenhos(itens, tol = 8) {
  const out = [];
  for (const it of itens) {
    if (!it || it.layer !== "FOG") continue;
    for (const poli of polilinhasDoDesenho(it)) poliParaSegs(out, poli.map((p) => transformaPonto(it, p)), tol);
  }
  return out;
}

function polilinhasDoDesenho(it) {
  if (it.type === "SHAPE") {
    const w = num(it.width, 0);
    const h = num(it.height, 0);
    let p = [];
    if (it.shapeType === "RECTANGLE") p = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
    else if (it.shapeType === "CIRCLE") {
      for (let i = 0; i < 32; i++) p.push({ x: (Math.cos((i / 32) * 2 * Math.PI) * w) / 2, y: (Math.sin((i / 32) * 2 * Math.PI) * h) / 2 });
    } else if (it.shapeType === "TRIANGLE") p = [{ x: 0, y: 0 }, { x: w / 2, y: h }, { x: -w / 2, y: h }];
    else if (it.shapeType === "HEXAGON") {
      const r = Math.min(w, h) / 2;
      for (let i = 0; i < 6; i++) p.push({ x: Math.sin(i * 60 * RAD) * r, y: -Math.cos(i * 60 * RAD) * r });
    }
    return p.length ? [p.concat([p[0]])] : [];
  }
  if (it.type === "LINE" && it.startPosition && it.endPosition) return [[it.startPosition, it.endPosition]];
  if (it.type === "CURVE" && Array.isArray(it.points) && it.points.length > 1) {
    const st = it.style || {};
    const fechada = num(st.fillOpacity, 0) > 0 || Boolean(st.closed);
    return [fechada ? it.points.concat([it.points[0]]) : it.points];
  }
  if (it.type === "PATH" && Array.isArray(it.commands)) {
    const polis = [];
    let atual = [];
    let ini = null;
    let ult = { x: 0, y: 0 };
    const fecha = () => {
      if (atual.length > 1) polis.push(atual);
      atual = [];
    };
    for (const c of it.commands) {
      const v = c[0];
      if (v === 0) {
        fecha();
        ult = { x: c[1], y: c[2] };
        ini = ult;
        atual = [ult];
      } else if (v === 1) {
        ult = { x: c[1], y: c[2] };
        atual.push(ult);
      } else if (v === 2 || v === 3) {
        const p1 = { x: c[1], y: c[2] };
        const p2 = { x: c[3], y: c[4] };
        for (let k = 1; k <= 8; k++) {
          const t = k / 8;
          const a = (1 - t) * (1 - t);
          const b = 2 * (1 - t) * t;
          const d = t * t;
          atual.push({ x: a * ult.x + b * p1.x + d * p2.x, y: a * ult.y + b * p1.y + d * p2.y });
        }
        ult = p2;
      } else if (v === 4) {
        const p1 = { x: c[1], y: c[2] };
        const p2 = { x: c[3], y: c[4] };
        const p3 = { x: c[5], y: c[6] };
        for (let k = 1; k <= 10; k++) {
          const t = k / 10;
          const u = 1 - t;
          atual.push({
            x: u * u * u * ult.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
            y: u * u * u * ult.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
          });
        }
        ult = p3;
      } else if (v === 5) {
        if (ini) atual.push(ini);
        fecha();
      }
    }
    fecha();
    return polis;
  }
  return [];
}

// ---------- Luzes ----------

function semente(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 10;
}

// A configuração da Luz DI que um item usa: a própria, ou uma luz neutra feita a partir da luz do Dynamic Fog.
export function configDoItem(item, dpi, usarDF) {
  const meta = item.metadata || {};
  if (meta[K_LUZ]) return normalizaLuz(meta[K_LUZ]);
  const df = meta[K_DF];
  if (!usarDF || !df || typeof df !== "object") return null;
  const raio = num(df.attenuationRadius, 12 * 150) / dpi;
  const fall = clamp(num(df.falloff, 1), 0, 1.5);
  const cone = num(df.outerAngle, 360);
  return normalizaLuz({
    preset: "dynamic-fog",
    cor: "#fff4e0",
    intensidade: 0.95,
    raio,
    forte: raio * clamp(1 - fall / 1.6, 0.15, 0.95),
    brilho: 0.15,
    animacao: "nenhuma",
    cone: cone >= 360 ? 360 : cone,
    direcao: num(df.rotation, 0),
    sombras: true,
    suave: true,
    origemDF: true,
  });
}

// Uma luz pronta para o shader. dpi = tamanho de um quadrado em unidades do mundo.
export function luzParaShader(item, cfg, dpi) {
  const raio = Math.max(1, cfg.raio * dpi);
  const meia = cfg.cone >= 360 ? 3.2 : (cfg.cone / 2) * RAD;
  const th = (num(item.rotation, 0) + num(cfg.direcao, 0)) * RAD;
  return {
    id: item.id,
    x: item.position.x,
    y: item.position.y,
    raio,
    cor: hexParaRgb(cfg.cor),
    intensidade: cfg.intensidade,
    miolo: clamp(cfg.forte / Math.max(cfg.raio, 0.001), 0, 0.97),
    anim: ANIM[cfg.animacao] || 0,
    vel: cfg.velocidade,
    forca: cfg.forca,
    semente: semente(item.id),
    cone: meia,
    dir: [Math.sin(th), -Math.cos(th)],
    suave: Math.min(meia, 7 * RAD),
    fonte: cfg.suave ? 0.18 * dpi : 0,
    sombras: cfg.sombras,
    brilho: cfg.brilho,
    travado: Boolean(item.locked),
    paredes: [],
  };
}

function distSeg(px, py, s) {
  const dx = s[2] - s[0];
  const dy = s[3] - s[1];
  const L2 = dx * dx + dy * dy || 1e-9;
  const t = clamp(((px - s[0]) * dx + (py - s[1]) * dy) / L2, 0, 1);
  return Math.hypot(s[0] + t * dx - px, s[1] + t * dy - py);
}

// Quanto do "céu" da luz a parede ocupa (ângulo visto da luz). Paredes grandes e perto valem mais.
function anguloVisto(px, py, s) {
  const a1 = Math.atan2(s[1] - py, s[0] - px);
  const a2 = Math.atan2(s[3] - py, s[2] - px);
  let d = Math.abs(a1 - a2);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return d;
}

// Distribui as paredes entre as luzes sem passar do orçamento de uniforms da placa de vídeo.
// orcamento = quantos vec3 o efeito pode usar no total. Cada luz gasta 6, cada parede 4/3.
//
// Para o shader quase nunca precisar ser recompilado (o que fazia a noite piscar), a forma dele é fixa:
// as luzes ocupam "vagas" de 4 em 4 (4, 8, 12, 16) e todas as vagas testam o mesmo número de paredes
// (um "balde": 8, 12, 16, 24...), que só cresce quando alguma luz precisa de mais. Vaga vazia não ilumina.
const BALDES = [0, 4, 8, 12, 16, 24, 32, 48, 64];
const balde = (n) => BALDES.find((b) => b >= n) ?? 64;
export function distribuiParedes(luzes, segs, orcamento, memoria = new Map(), maxPorLuz = 64) {
  const cand = luzes.map((l) => {
    if (!l.sombras) return [];
    const lista = [];
    for (const s of segs) {
      if (distSeg(l.x, l.y, s) < l.raio) lista.push({ s, peso: anguloVisto(l.x, l.y, s) });
    }
    lista.sort((a, b) => b.peso - a.peso);
    return lista.map((c) => c.s);
  });
  const vagas = Math.max(4, Math.ceil(luzes.length / 4) * 4);
  const precisa = cand.reduce((m, c) => Math.max(m, Math.min(c.length, maxPorLuz)), 0);
  let b = balde(Math.max(8, precisa));
  const ant = memoria.get("__balde");
  if (ant !== undefined && ant >= b && ant <= 2 * b + 8) b = ant; // não encolhe por pouco
  const custo = (bb) => 4 + vagas * (6 + Math.ceil((bb * 4) / 3));
  while (b > 0 && custo(b) > orcamento) b = BALDES[BALDES.indexOf(b) - 1];
  memoria.set("__balde", b);
  luzes.forEach((l, i) => {
    l.paredes = cand[i].slice(0, b);
    l.paredesCortadas = Math.max(0, cand[i].length - b);
  });
  return { vagas, balde: b };
}

// Luz de enfeite para as vagas vazias: raio zero, não ilumina nada.
export const LUZ_VAZIA = { id: "", x: 1e7, y: 1e7, raio: 0, cor: [0, 0, 0], intensidade: 0, miolo: 0, anim: 0, vel: 1, forca: 0, semente: 0, cone: 3.2, dir: [0, -1], suave: 0, fonte: 0, sombras: false, brilho: 0, paredes: [] };

// As paredes só mudam quando o Dynamic Fog mexe nelas; não precisa simplificar tudo de novo a cada token que anda.
const memoParedes = new WeakMap();
function segsComMemoria(paredes, dpi) {
  const m = memoParedes.get(paredes);
  if (m && m.dpi === dpi) return m.segs;
  const segs = segmentosDeParedes(paredes, dpi * 0.06);
  memoParedes.set(paredes, { dpi, segs });
  return segs;
}

// A luz do ambiente que esta tela mostra (o mestre pode ver mais claro) e o ganho das luzes:
// de dia as luzes quase somem, à noite aparecem inteiras.
export function ambienteFinal(base, amb, papel, local) {
  const lumBase = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2];
  const claro = papel === "GM" ? clamp(num(local && local.mestreClaro, 0.25), 0, 0.9) : 0;
  const ambAlvo = base.map((c) => c + (1 - c) * claro);
  const ganho = num(amb.ganho, 1) * clamp(1.15 - lumBase, 0.15, 1);
  return { ambAlvo, ganho, lumBase };
}

// ---------- A cena inteira ----------
// entrada: { itens, paredesLocais, metaCena, dpi, papel, local, vista, orcamento, tempoAmb }
// saída: { ativo, sksl, chave, uniforms, ambAlvo, resumo }
export function planejaCena(ent) {
  const amb = normalizaAmb(ent.metaCena);
  const dpi = ent.dpi > 0 ? ent.dpi : 150;
  const mestre = ent.papel === "GM";
  const local = ent.local || {};
  const qualidade = local.qualidade && local.qualidade !== "auto" ? local.qualidade : amb.qualidade;
  const segsDF = segsComMemoria(ent.paredesLocais || [], dpi);
  const origemParedes = segsDF.length ? "dynamic-fog" : "desenhos";
  const segs = segsDF.length ? segsDF : segmentosDeDesenhos(ent.itens || [], dpi * 0.06);

  const todas = [];
  for (const it of ent.itens || []) {
    if (!it || !it.position || !it.metadata) continue;
    const cfg = configDoItem(it, dpi, amb.dfLuzes);
    if (!cfg || !cfg.ligada) continue;
    if (it.visible === false && !mestre) continue;
    todas.push(luzParaShader(it, cfg, dpi));
  }

  // Mais luzes do que o efeito aguenta: ficam as que aparecem na tela (e as maiores).
  let luzes = todas;
  if (todas.length > MAX_LUZES) {
    const v = ent.vista;
    const nota = (l) => {
      if (!v) return l.raio;
      const fora = Math.max(0, Math.abs(l.x - v.cx) - v.w / 2) + Math.max(0, Math.abs(l.y - v.cy) - v.h / 2);
      return (fora < l.raio ? 1e9 : 0) + l.raio - fora;
    };
    luzes = todas.slice().sort((a, b) => nota(b) - nota(a)).slice(0, MAX_LUZES);
  }
  // Ordem fixa (pelo id): o Owlbear reordena os itens quando um token é mexido, e mudar a ordem das luzes
  // mudaria o shader, que o Owlbear teria que recompilar (a noite piscava ao soltar um token).
  luzes = luzes.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  if (qualidade === "baixa") luzes.forEach((l) => (l.sombras = false));
  const forma = distribuiParedes(luzes, segs, Math.max(60, (ent.orcamento || 220) - 4), ent.memoria);
  const e = { paredes: new Array(forma.vagas).fill(forma.balde), amostras: qualidade === "alta" ? 3 : 1 };
  const comVagas = luzes.concat(new Array(forma.vagas - luzes.length).fill(LUZ_VAZIA));

  const base = ent.ambRgb || corAmbiente(amb);
  const { ambAlvo, ganho, lumBase } = ambienteFinal(base, amb, ent.papel, local);
  const cicloAtivo = amb.ciclo.estado !== "parado";

  const ativo = local.ligado !== false && (luzes.length > 0 || lumBase < 0.995 || cicloAtivo);
  return {
    ativo,
    estrutura: e,
    chave: chaveEstrutura(e),
    sksl: ativo ? gerarShader(e) : "",
    uniforms: ativo ? montarUniforms(comVagas, ambAlvo, { ganho, pontilhado: 1 / 255 }, e, ent.limites || null) : [],
    limites: ent.limites || null,
    ambAlvo,
    ganho,
    luzes,
    cicloAtivo,
    transicao: amb.transicao,
    resumo: {
      luzes: luzes.length,
      luzesNaCena: todas.length,
      paredes: segs.length,
      origemParedes,
      paredesPorLuz: luzes.map((l) => l.paredes.length),
      paredesCortadas: luzes.reduce((t, l) => t + (l.paredesCortadas || 0), 0),
      qualidade,
      nivel: amb.nivel,
      mapa: ent.limites ? [Math.round(ent.limites.min.x), Math.round(ent.limites.min.y), Math.round(ent.limites.max.x), Math.round(ent.limites.max.y)] : null,
    },
  };
}
