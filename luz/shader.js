// Gera o efeito de luz (em SkSL, a linguagem de shader da Skia, que o Owlbear usa) e os valores que ele recebe.
//
// Como funciona: um único efeito cobre a tela, embaixo da névoa, no modo de mistura HARD_LIGHT.
// Ele calcula, para cada ponto do mapa, quanta luz chega ali (M): a luz do ambiente mais a de cada fonte.
// O HARD_LIGHT faz o resto: com M < 1 ele escurece o mapa (multiplica), com M = 1 deixa como está e
// com M > 1 clareia (o miolo da luz "estoura"). Assim tudo sai de uma passada só, sem perder qualidade.
//
// O Owlbear não aceita vetores (arrays) de uniforms, só valores soltos (número, vec2, vec3, mat3).
// Então cada luz vira 6 vec3 (L0p, L0c, ...) e as paredes de cada luz viram uma fila de vec3 (W0_0, W0_1, ...),
// e o código do shader é gerado de acordo com quantas luzes e paredes existem.
//
// O rastro: o Owlbear só conta a nova posição de um token quando ele é solto. Para a luz acompanhar o arraste,
// cada token com luz que está selecionado ganha dois efeitos presos a ele (que o Owlbear move junto, em tempo real):
// um escurece onde a luz estava e o outro acende onde o token está agora. Parado, os dois não fazem nada.

export const MAX_LUZES = 16;
export const ANIM = { nenhuma: 0, fogo: 1, pulsar: 2, piscar: 3, falhando: 4 };
const LONGE = 1e7; // parede "vazia": fica longe de tudo e nunca corta a luz

// e = { paredes: [quantas paredes cada luz testa], amostras: 1 ou 3 (sombra dura ou suave) }
export function chaveEstrutura(e) {
  return e.amostras + "|" + e.paredes.join(",");
}

const FUNCOES = `
float hash1(float n) { return fract(sin(n) * 43758.5453123); }
float hash2(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }
float ruido(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(hash1(i), hash1(i + 1.0), u);
}
// a = (miolo, tipo de animação, velocidade)   b = (força, semente, meia-abertura do cone)
float anima(vec3 a, vec3 b) {
  float forca = b.x;
  float t = time * a.z + b.y * 13.0;
  if (a.y < 0.5) { return 1.0; }
  if (a.y < 1.5) {
    float n = ruido(t * 6.0) * 0.5 + ruido(t * 11.0 + 3.1) * 0.3 + ruido(t * 23.0 + 7.7) * 0.2;
    return 1.0 - forca * n;
  }
  if (a.y < 2.5) { return 1.0 - forca * (0.5 - 0.5 * cos(t * 3.14159265)); }
  if (a.y < 3.5) {
    float f = fract(t * 0.5);
    return 1.0 - forca * smoothstep(0.45, 0.5, f) * (1.0 - smoothstep(0.95, 1.0, f));
  }
  float h = hash1(floor(t * 8.0) + b.y);
  return 1.0 - forca * step(h, 0.2) * (0.5 + 0.5 * hash1(floor(t * 37.0) + b.y));
}
// 1 se o caminho do ponto p até a luz l atravessa a parede w (de w.xy até w.zw)
float corta(vec2 p, vec2 l, vec4 w) {
  vec2 r = l - p;
  vec2 s = w.zw - w.xy;
  float den = r.x * s.y - r.y * s.x;
  if (abs(den) < 0.000001) { return 0.0; }
  vec2 q = w.xy - p;
  float t = (q.x * s.y - q.y * s.x) / den;
  float u = (q.x * r.y - q.y * r.x) / den;
  return (t > 0.0 && t < 1.0 && u >= 0.0 && u <= 1.0) ? 1.0 : 0.0;
}
vec3 corta3(vec2 p, vec2 l, vec2 n, vec4 w) {
  return vec3(corta(p, l, w), corta(p, l + n, w), corta(p, l - n, w));
}
// Fora do mapa (lim0.z = 1 liga o limite) o efeito não mexe em nada.
bool foraDoMapa(vec2 p) {
  return lim0.z > 0.5 && (p.x < lim0.x || p.y < lim0.y || p.x > lim1.x || p.y > lim1.y);
}
`;
const INVERSA = `
mat3 inv3(mat3 m) {
  float a00 = m[0][0]; float a01 = m[0][1]; float a02 = m[0][2];
  float a10 = m[1][0]; float a11 = m[1][1]; float a12 = m[1][2];
  float a20 = m[2][0]; float a21 = m[2][1]; float a22 = m[2][2];
  float b01 = a22 * a11 - a12 * a21;
  float b11 = -a22 * a10 + a12 * a20;
  float b21 = a21 * a10 - a11 * a20;
  float det = a00 * b01 + a01 * b11 + a02 * b21;
  return mat3(b01, -a22 * a01 + a02 * a21, a12 * a01 - a02 * a11,
              b11, a22 * a00 - a02 * a20, -a12 * a00 + a02 * a10,
              b21, -a21 * a00 + a01 * a20, a11 * a00 - a01 * a10) / det;
}
`;

// O número de cada float da fila de paredes, escrito como componente de um vec3 (W0_3.y etc.)
function comp(i, idx) {
  return `W${i}_${Math.floor(idx / 3)}.${"xyz"[idx % 3]}`;
}

// A luz i vista do ponto p, com o centro em lp: devolve (quanto ilumina, quanto "estoura" no miolo).
function funcaoLuz(i, k, amostras) {
  const P = `L${i}`;
  const s = [];
  s.push(`vec2 luz${i}(vec2 p, vec2 lp) {`);
  s.push(`  float R = ${P}p.z;`);
  s.push(`  vec2 dv = p - lp;`);
  s.push(`  float d = length(dv);`);
  s.push(`  if (d >= R) { return vec2(0.0); }`);
  s.push(`  float an = anima(${P}a, ${P}b);`);
  s.push(`  float m = ${P}a.x;`);
  s.push(`  float x = clamp((d - m * R) / max(R * (1.0 - m), 1.0), 0.0, 1.0);`);
  s.push(`  float f = 1.0 - x * x;`);
  s.push(`  f = f * f;`);
  s.push(`  if (${P}b.z < 3.14) {`);
  s.push(`    float c = dot(dv / max(d, 0.001), ${P}d.xy);`);
  s.push(`    float ang = acos(clamp(c, -1.0, 1.0));`);
  s.push(`    float cone = 1.0 - smoothstep(${P}b.z - ${P}d.z, ${P}b.z + 0.0001, ang);`);
  s.push(`    f *= mix(1.0, cone, smoothstep(0.0, R * 0.04, d));`);
  s.push(`  }`);
  s.push(`  float vis = 1.0;`);
  if (k > 0) {
    s.push(`  if (${P}s.y > 0.5 && f > 0.0) {`);
    s.push(`    vec2 nrm = vec2(-dv.y, dv.x) / max(d, 0.001) * ${P}s.x;`);
    s.push(`    vec3 bl = vec3(0.0);`);
    for (let j = 0; j < k; j++) {
      const b = j * 4;
      const w = `vec4(${comp(i, b)}, ${comp(i, b + 1)}, ${comp(i, b + 2)}, ${comp(i, b + 3)})`;
      if (amostras === 3) s.push(`    bl = max(bl, corta3(p, lp, nrm, ${w}));`);
      else s.push(`    bl.x = max(bl.x, corta(p, lp, ${w}));`);
    }
    s.push(amostras === 3 ? `    vis = 1.0 - (bl.x + bl.y + bl.z) / 3.0;` : `    vis = 1.0 - bl.x;`);
    s.push(`  }`);
  }
  s.push(`  float quente = exp(-d * d / (R * R * 0.015));`);
  s.push(`  return vec2(f, quente * ${P}s.z) * (vis * an);`);
  s.push(`}`);
  return s.join("\n");
}

function uniformsDeclarados(i, k) {
  const L = [];
  for (const s of ["p", "c", "a", "b", "d", "s"]) L.push(`uniform vec3 L${i}${s};`);
  for (let j = 0; j < Math.ceil((k * 4) / 3); j++) L.push(`uniform vec3 W${i}_${j};`);
  return L;
}

export function gerarShader(e) {
  const L = [];
  L.push("uniform float time;");
  L.push("uniform vec3 amb;"); // luz do ambiente (cor × nível)
  L.push("uniform vec3 ajuste;"); // x: ganho das luzes, y: pontilhado contra faixas, z: reservado
  L.push("uniform vec3 lim0;", "uniform vec3 lim1;"); // o retângulo do mapa (mín, máx) e se ele vale
  e.paredes.forEach((k, i) => L.push(...uniformsDeclarados(i, k)));
  L.push(FUNCOES);
  e.paredes.forEach((k, i) => L.push(funcaoLuz(i, k, e.amostras)));
  L.push("half4 main(float2 coord) {");
  L.push("  vec2 p = coord;");
  L.push("  if (foraDoMapa(p)) { return half4(0.0); }");
  L.push("  vec3 soma = vec3(0.0);");
  L.push("  vec3 calor = vec3(0.0);");
  e.paredes.forEach((k, i) => {
    L.push(`  { vec2 r = luz${i}(p, L${i}p.xy); soma += L${i}c * r.x; calor += L${i}c * r.y; }`);
  });
  // As luzes somadas saturam devagar (não estouram tudo em branco quando se sobrepõem);
  // só o miolo quente de cada luz passa de 1 e clareia além do mapa.
  L.push("  vec3 I = 1.0 - exp(-soma * ajuste.x * 1.6);");
  L.push("  vec3 M = amb + (1.0 - amb) * I + calor * ajuste.x;");
  L.push("  M += (hash2(coord) - 0.5) * ajuste.y;");
  L.push("  return half4(clamp(M * 0.5, 0.0, 1.0), 1.0);");
  L.push("}");
  return L.join("\n");
}

// O rastro de uma luz durante o arraste. modo "escurece" (HARD_LIGHT) ou "clareia" (COLOR_DODGE).
// ks[0] = paredes da luz arrastada; ks[1..] = paredes das outras luzes que alcançam a mesma área
// (elas entram na conta para o rastro não clarear demais onde já havia outra luz).
//
// Onde o token está agora: o efeito anda preso ao token, e modelView leva os pontos dele até a tela
// na posição ao vivo. Voltando da tela para o mundo com a inversa de view, sai a posição ao vivo da origem
// do efeito. Parado, ela é a posição em que o efeito foi posto (P0 = posição fixa - H, ou P0 - 2H se o
// Owlbear desenhar o retângulo centrado); a diferença é o quanto o token andou. Se a conta não fecha com
// nenhuma das duas, o efeito não faz nada (falha segura). Onde não há nada a mudar, a saída é transparente.
// Td = (marcadores de teste ligados, raio dos marcadores).
export function gerarShaderRastro(ks, amostras, modo) {
  const L = [];
  L.push("uniform float time;", "uniform mat3 modelView;", "uniform mat3 view;");
  L.push("uniform vec3 amb;", "uniform vec3 ajuste;", "uniform vec3 Tf;", "uniform vec3 Td;", "uniform vec3 lim0;", "uniform vec3 lim1;");
  ks.forEach((k, i) => L.push(...uniformsDeclarados(i, k)));
  L.push(FUNCOES);
  L.push(INVERSA);
  ks.forEach((k, i) => L.push(funcaoLuz(i, k, amostras)));
  L.push(`vec3 mDe(vec3 soma, vec3 calor) {
  vec3 I = 1.0 - exp(-soma * ajuste.x * 1.6);
  return amb + (1.0 - amb) * I + calor * ajuste.x;
}
vec2 mundo(vec2 c, mat3 vi) {
  vec2 s = (vec3(c, 1.0) * modelView).xy;
  return (vec3(s, 1.0) * vi).xy;
}`);
  L.push("half4 main(float2 coord) {");
  L.push("  mat3 vi = inv3(view);");
  L.push("  float H = Tf.z;");
  L.push("  vec2 P0 = Tf.xy - vec2(H);");
  L.push("  vec2 d1 = mundo(vec2(0.0), vi) - P0;");
  L.push("  vec2 d2 = d1 + vec2(2.0 * H);");
  L.push("  vec2 desl = dot(d1, d1) <= dot(d2, d2) ? d1 : d2;");
  L.push("  vec2 pw = mundo(coord, vi);");
  if (modo === "escurece") {
    // Marcadores de teste: anel vermelho onde a luz está para o Owlbear, verde onde o rastro acha que o token está.
    L.push("  if (Td.x > 0.5) {");
    L.push("    float rv = abs(length(pw - Tf.xy) - Td.y);");
    L.push("    float rg = abs(length(pw - (Tf.xy + desl)) - Td.y * 0.7);");
    L.push("    if (rv < Td.y * 0.12) { return half4(1.0, 0.0, 0.0, 1.0); }");
    L.push("    if (rg < Td.y * 0.12) { return half4(0.0, 1.0, 0.0, 1.0); }");
    L.push("  }");
  }
  L.push("  float dd = length(desl);");
  L.push("  if (!(dd >= 0.5 && dd <= H)) { return half4(0.0); }"); // parado, longe demais ou conta inválida (NaN)
  L.push("  if (foraDoMapa(pw)) { return half4(0.0); }");
  L.push("  vec2 vivo = Tf.xy + desl;");
  L.push("  vec3 soma = vec3(0.0);");
  L.push("  vec3 calor = vec3(0.0);");
  ks.forEach((k, i) => {
    if (i > 0) L.push(`  { vec2 r = luz${i}(pw, L${i}p.xy); soma += L${i}c * r.x; calor += L${i}c * r.y; }`);
  });
  L.push("  vec2 a = luz0(pw, Tf.xy);");
  L.push("  vec2 b = luz0(pw, vivo);");
  L.push("  vec3 F = mDe(soma + L0c * b.x, calor + L0c * b.y) / max(mDe(soma + L0c * a.x, calor + L0c * a.y), vec3(0.001));");
  if (modo === "escurece") {
    L.push("  vec3 m = clamp(min(F, vec3(1.0)), 0.0, 1.0);");
    L.push("  if (m.x > 0.999 && m.y > 0.999 && m.z > 0.999) { return half4(0.0); }");
    L.push("  return half4(m * 0.5, 1.0);");
  } else {
    L.push("  vec3 g = max(F, vec3(1.0));");
    L.push("  if (g.x < 1.001 && g.y < 1.001 && g.z < 1.001) { return half4(0.0); }");
    L.push("  return half4(clamp(1.0 - 1.0 / g, 0.0, 0.996), 1.0);");
  }
  L.push("}");
  return L.join("\n");
}

const v3 = (x, y, z) => ({ x, y, z });

function uniformsDaLuz(u, l, i, kParedes) {
  const P = `L${i}`;
  const k = l.intensidade;
  u.push({ name: P + "p", value: v3(l.x, l.y, l.raio) });
  u.push({ name: P + "c", value: v3(l.cor[0] * k, l.cor[1] * k, l.cor[2] * k) });
  u.push({ name: P + "a", value: v3(l.miolo, l.anim, l.vel) });
  u.push({ name: P + "b", value: v3(l.forca, l.semente, l.cone) });
  u.push({ name: P + "d", value: v3(l.dir[0], l.dir[1], l.suave) });
  u.push({ name: P + "s", value: v3(l.fonte, l.sombras ? 1 : 0, l.brilho) });
  const fila = [];
  for (let j = 0; j < kParedes; j++) {
    const w = l.paredes[j] || [LONGE, LONGE, LONGE + 1, LONGE];
    fila.push(w[0], w[1], w[2], w[3]);
  }
  while (fila.length % 3) fila.push(0);
  for (let j = 0; j < fila.length / 3; j++) u.push({ name: `W${i}_${j}`, value: v3(fila[3 * j], fila[3 * j + 1], fila[3 * j + 2]) });
}

// luzes: [{ x, y, raio, cor: [r,g,b] (0..1), intensidade, miolo, anim, vel, forca, semente,
//           cone (meia-abertura, rad), dir: [dx,dy], suave (rad), fonte, sombras, brilho, paredes: [[ax,ay,bx,by], ...] }]
// amb: [r,g,b]   ajuste: { ganho, pontilhado }
function uniformsLimite(u, lim) {
  u.push({ name: "lim0", value: lim ? v3(lim.min.x, lim.min.y, 1) : v3(0, 0, 0) });
  u.push({ name: "lim1", value: lim ? v3(lim.max.x, lim.max.y, 0) : v3(0, 0, 0) });
}

export function montarUniforms(luzes, amb, ajuste, e, lim) {
  const u = [];
  u.push({ name: "amb", value: v3(amb[0], amb[1], amb[2]) });
  u.push({ name: "ajuste", value: v3(ajuste.ganho, ajuste.pontilhado, 0) });
  uniformsLimite(u, lim);
  luzes.forEach((l, i) => uniformsDaLuz(u, l, i, e.paredes[i]));
  return u;
}

// Os valores do rastro: luzes[0] é a arrastada (na posição fixa, a que o Owlbear conhece), as outras são vizinhas.
export function uniformsRastro(luzes, ks, amb, ajuste, H, lim, marcadores) {
  const u = [];
  u.push({ name: "amb", value: v3(amb[0], amb[1], amb[2]) });
  u.push({ name: "ajuste", value: v3(ajuste.ganho, ajuste.pontilhado, 0) });
  u.push({ name: "Tf", value: v3(luzes[0].x, luzes[0].y, H) });
  u.push({ name: "Td", value: v3(marcadores ? 1 : 0, marcadores || 0, 0) });
  uniformsLimite(u, lim);
  luzes.forEach((l, i) => uniformsDaLuz(u, l, i, ks[i]));
  return u;
}
