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
`;

// O número de cada float da fila de paredes, escrito como componente de um vec3 (W0_3.y etc.)
function comp(i, idx) {
  return `W${i}_${Math.floor(idx / 3)}.${"xyz"[idx % 3]}`;
}

function blocoLuz(i, k, amostras) {
  const P = `L${i}`;
  const s = [];
  s.push(`  {`);
  s.push(`    vec2 lp = ${P}p.xy;`);
  s.push(`    float R = ${P}p.z;`);
  s.push(`    vec2 dv = p - lp;`);
  s.push(`    float d = length(dv);`);
  s.push(`    if (d < R) {`);
  s.push(`      float an = anima(${P}a, ${P}b);`);
  s.push(`      float m = ${P}a.x;`);
  s.push(`      float x = clamp((d - m * R) / max(R * (1.0 - m), 1.0), 0.0, 1.0);`);
  s.push(`      float f = 1.0 - x * x;`);
  s.push(`      f = f * f;`);
  s.push(`      if (${P}b.z < 3.14) {`);
  s.push(`        float c = dot(dv / max(d, 0.001), ${P}d.xy);`);
  s.push(`        float ang = acos(clamp(c, -1.0, 1.0));`);
  s.push(`        float cone = 1.0 - smoothstep(${P}b.z - ${P}d.z, ${P}b.z + 0.0001, ang);`);
  s.push(`        f *= mix(1.0, cone, smoothstep(0.0, R * 0.04, d));`);
  s.push(`      }`);
  s.push(`      float vis = 1.0;`);
  if (k > 0) {
    s.push(`      if (${P}s.y > 0.5 && f > 0.0) {`);
    s.push(`        vec2 nrm = vec2(-dv.y, dv.x) / max(d, 0.001) * ${P}s.x;`);
    s.push(`        vec3 bl = vec3(0.0);`);
    for (let j = 0; j < k; j++) {
      const b = j * 4;
      const w = `vec4(${comp(i, b)}, ${comp(i, b + 1)}, ${comp(i, b + 2)}, ${comp(i, b + 3)})`;
      if (amostras === 3) s.push(`        bl = max(bl, corta3(p, lp, nrm, ${w}));`);
      else s.push(`        bl.x = max(bl.x, corta(p, lp, ${w}));`);
    }
    s.push(amostras === 3 ? `        vis = 1.0 - (bl.x + bl.y + bl.z) / 3.0;` : `        vis = 1.0 - bl.x;`);
    s.push(`      }`);
  }
  s.push(`      float quente = exp(-d * d / (R * R * 0.015));`);
  s.push(`      soma += ${P}c * f * vis * an;`);
  s.push(`      calor += ${P}c * quente * ${P}s.z * vis * an;`);
  s.push(`    }`);
  s.push(`  }`);
  return s.join("\n");
}

export function gerarShader(e) {
  const L = [];
  L.push("uniform float time;");
  L.push("uniform vec3 amb;"); // luz do ambiente (cor × nível)
  L.push("uniform vec3 ajuste;"); // x: ganho das luzes, y: pontilhado contra faixas, z: reservado
  e.paredes.forEach((k, i) => {
    for (const s of ["p", "c", "a", "b", "d", "s"]) L.push(`uniform vec3 L${i}${s};`);
    for (let j = 0; j < Math.ceil((k * 4) / 3); j++) L.push(`uniform vec3 W${i}_${j};`);
  });
  L.push(FUNCOES);
  L.push("half4 main(float2 coord) {");
  L.push("  vec2 p = coord;");
  L.push("  vec3 soma = vec3(0.0);");
  L.push("  vec3 calor = vec3(0.0);");
  e.paredes.forEach((k, i) => L.push(blocoLuz(i, k, e.amostras)));
  // As luzes somadas saturam devagar (não estouram tudo em branco quando se sobrepõem);
  // só o miolo quente de cada luz passa de 1 e clareia além do mapa.
  L.push("  vec3 I = 1.0 - exp(-soma * ajuste.x * 1.6);");
  L.push("  vec3 M = amb + (1.0 - amb) * I + calor * ajuste.x;");
  L.push("  M += (hash2(coord) - 0.5) * ajuste.y;");
  L.push("  return half4(clamp(M * 0.5, 0.0, 1.0), 1.0);");
  L.push("}");
  return L.join("\n");
}

const v3 = (x, y, z) => ({ x, y, z });

// luzes: [{ x, y, raio, cor: [r,g,b] (0..1), intensidade, miolo, anim, vel, forca, semente,
//           cone (meia-abertura, rad), dir: [dx,dy], suave (rad), fonte, sombras, brilho, paredes: [[ax,ay,bx,by], ...] }]
// amb: [r,g,b]   ajuste: { ganho, pontilhado }
export function montarUniforms(luzes, amb, ajuste, e) {
  const u = [];
  u.push({ name: "amb", value: v3(amb[0], amb[1], amb[2]) });
  u.push({ name: "ajuste", value: v3(ajuste.ganho, ajuste.pontilhado, 0) });
  luzes.forEach((l, i) => {
    const P = `L${i}`;
    const k = l.intensidade;
    u.push({ name: P + "p", value: v3(l.x, l.y, l.raio) });
    u.push({ name: P + "c", value: v3(l.cor[0] * k, l.cor[1] * k, l.cor[2] * k) });
    u.push({ name: P + "a", value: v3(l.miolo, l.anim, l.vel) });
    u.push({ name: P + "b", value: v3(l.forca, l.semente, l.cone) });
    u.push({ name: P + "d", value: v3(l.dir[0], l.dir[1], l.suave) });
    u.push({ name: P + "s", value: v3(l.fonte, l.sombras ? 1 : 0, l.brilho) });
    const kParedes = e.paredes[i];
    const fila = [];
    for (let j = 0; j < kParedes; j++) {
      const w = l.paredes[j] || [LONGE, LONGE, LONGE + 1, LONGE];
      fila.push(w[0], w[1], w[2], w[3]);
    }
    while (fila.length % 3) fila.push(0);
    for (let j = 0; j < fila.length / 3; j++) u.push({ name: `W${i}_${j}`, value: v3(fila[3 * j], fila[3 * j + 1], fila[3 * j + 2]) });
  });
  return u;
}
