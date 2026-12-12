// O painel da Luz DI: o ambiente da cena (dia, noite, breu...), os ajustes desta tela,
// a lista de luzes e o diagnóstico. O mestre vê tudo; o jogador vê só os ajustes da própria tela.
import OBR from "./obr.js?v=4";
import { K_LUZ, K_AMB, K_ESTADO, PRESETS_AMB, PRESETS_LUZ, normalizaAmb, normalizaLuz, lerLocal, gravaLocal, ambienteDoCiclo, fracaoCiclo, ancoraPara } from "./nucleo.js?v=4";
import { h, faixa, marca, escolha, aplicaTema, q } from "./comum.js?v=4";

const raiz = document.getElementById("conteudo");
let papel = "PLAYER";
let amb = normalizaAmb({});
let itens = [];
let pronta = false;
let timerAmb = null;
const diagBox = h("pre", { class: "diag" });

OBR.onReady(async () => {
  try {
    aplicaTema(await OBR.theme.getTheme());
    OBR.theme.onChange(aplicaTema);
    papel = await OBR.player.getRole();
    OBR.player.onChange((p) => {
      if (p && p.role && p.role !== papel) {
        papel = p.role;
        desenha();
      }
    });
    OBR.scene.onReadyChange((r) => {
      pronta = r;
      carregaCena();
    });
    pronta = await OBR.scene.isReady();
    await carregaCena();
    window.addEventListener("storage", (e) => {
      if (e.key === K_ESTADO) mostraDiag();
    });
    setInterval(mostraDiag, 1500);
  } catch (e) {
    raiz.replaceChildren(h("p", { class: "nota aviso", text: "Erro: " + (e && e.message ? e.message : e) }));
  }
});

let desligas = [];
async function carregaCena() {
  for (const d of desligas) d();
  desligas = [];
  if (pronta) {
    const meta = await OBR.scene.getMetadata();
    amb = normalizaAmb(meta[K_AMB]);
    itens = await OBR.scene.items.getItems((i) => Boolean(i.metadata && i.metadata[K_LUZ]));
    desligas.push(OBR.scene.onMetadataChange((m) => {
      const antes = JSON.stringify(amb.ciclo);
      amb = normalizaAmb(m[K_AMB]);
      atualizaMarcados();
      if (JSON.stringify(amb.ciclo) !== antes) desenhaCiclo();
    }));
    desligas.push(OBR.scene.items.onChange((l) => {
      const novos = l.filter((i) => i.metadata && i.metadata[K_LUZ]);
      const ant = itens.map((i) => i.id + JSON.stringify(i.metadata[K_LUZ]) + i.name).join("|");
      const dep = novos.map((i) => i.id + JSON.stringify(i.metadata[K_LUZ]) + i.name).join("|");
      itens = novos;
      if (ant !== dep) desenhaLista();
    }));
  }
  desenha();
}

function salvaAmb() {
  clearTimeout(timerAmb);
  timerAmb = setTimeout(() => OBR.scene.setMetadata({ [K_AMB]: amb }), 150);
}
function salvaJa() {
  clearTimeout(timerAmb);
  OBR.scene.setMetadata({ [K_AMB]: amb });
}
// Escolher um ambiente à mão para o ciclo do dia.
function paraCiclo() {
  if (amb.ciclo.estado !== "parado") amb.ciclo = Object.assign({}, amb.ciclo, { estado: "parado" });
}

function corPreview(p) {
  const n = Math.round(Math.max(0.08, p.nivel) * 100);
  return `background: linear-gradient(135deg, ${p.cor} 0%, color-mix(in srgb, ${p.cor} ${n}%, #000) 100%)`;
}

let gradeAmb = null;
function atualizaMarcados() {
  if (!gradeAmb) return;
  for (const b of gradeAmb.querySelectorAll("button[data-p]")) b.setAttribute("aria-pressed", String(b.dataset.p === amb.preset));
}

let listaBox = null;
function desenhaLista() {
  if (!listaBox) return;
  if (!itens.length) {
    listaBox.replaceChildren(h("p", { class: "nota", text: "Nenhuma luz nesta cena. Clique com o botão direito num token e escolha Acender luz." }));
    return;
  }
  listaBox.replaceChildren(
    ...itens.map((it) => {
      const c = normalizaLuz(it.metadata[K_LUZ]);
      const nomePreset = (PRESETS_LUZ[c.preset] && PRESETS_LUZ[c.preset].nome) || "Personalizada";
      return h(
        "div",
        { class: "item-luz" },
        h("span", { class: "bola", style: `background:${c.cor};opacity:${c.ligada ? 1 : 0.3}` }),
        h("span", { class: "nome", title: it.name || "" }, it.name || "(sem nome)", " ", h("span", { class: "tipo", text: "· " + nomePreset + (c.ligada ? "" : " · apagada") })),
        h("button", {
          type: "button",
          class: "bt",
          text: c.ligada ? "Apagar" : "Acender",
          onclick: () =>
            OBR.scene.items.updateItems([it.id], (ds) => {
              for (const d of ds) d.metadata[K_LUZ] = Object.assign({}, d.metadata[K_LUZ], { ligada: !c.ligada });
            }),
        }),
        h("button", {
          type: "button",
          class: "bt",
          text: "Ir",
          title: "Selecionar e mostrar na tela",
          onclick: async () => {
            await OBR.player.select([it.id]);
            const b = await OBR.scene.items.getItemBounds([it.id]);
            const m = 400;
            await OBR.viewport.animateToBounds({ ...b, min: { x: b.min.x - m, y: b.min.y - m }, max: { x: b.max.x + m, y: b.max.y + m }, width: b.width + 2 * m, height: b.height + 2 * m, center: b.center });
          },
        })
      );
    })
  );
}

function mostraDiag() {
  let e = null;
  try {
    e = JSON.parse(localStorage.getItem(K_ESTADO) || "null");
  } catch (err) {}
  if (!e) {
    diagBox.textContent = "O motor da Luz DI ainda não respondeu nesta tela. Confira se a extensão está ligada na sala.";
    return;
  }
  const r = e.resumo || {};
  const idade = Math.round((Date.now() - e.hora) / 1000);
  diagBox.textContent = [
    `Motor: ${e.cena ? "com cena aberta" : "sem cena"} · efeito ${e.efeito ? "ligado" : "desligado"} (camada ${e.camada})`,
    `Luzes desenhadas: ${r.luzes ?? 0} de ${r.luzesNaCena ?? 0} na cena`,
    `Paredes: ${r.paredes ?? 0} (origem: ${r.origemParedes === "dynamic-fog" ? "Dynamic Fog" : "desenhos de névoa, sem portas"})`,
    `Paredes por luz: ${(r.paredesPorLuz || []).join(", ") || "—"}${r.paredesCortadas ? ` · ${r.paredesCortadas} ficaram de fora (orçamento da placa de vídeo)` : ""}`,
    `Qualidade: ${r.qualidade || "—"} · orçamento: ${e.orcamento} vec3 · shader: ${e.chave || "—"}`,
    `Eventos de itens recebidos: ${e.eventosItens} · atualizações: ${e.aplicacoes} · compilações: ${e.compilacoes}`,
    `Rastro do arraste: ${e.rastrosAtivos ?? 0} token(s) selecionado(s) com rastro agora · ${e.rastros ?? 0} criado(s) desde que abriu${e.rastrosRefeitos ? ` · ${e.rastrosRefeitos} refeito(s) por estarem fora do lugar` : ""}`,
    `Limite do mapa: ${r.mapa ? r.mapa.join(", ") : "nenhum (sem itens na camada de mapa)"}`,
    `Última notícia do motor: há ${idade}s · última volta completa: ${e.ultimaVolta || "—"}${e.travamentos ? ` · ${e.travamentos} travamento(s) destravado(s)` : ""}`,
    `Faxina: ${e.sobrasApagadas || 0} efeito(s) sem dono apagado(s) · efeito refeito ${e.efeitosRefeitos || 0} vez(es)${e.ultimaCompilacao ? ` · último shader novo às ${e.ultimaCompilacao}` : ""}`,
    e.erros && e.erros.length ? "Erros:\n" + e.erros.join("\n") : "Sem erros.",
  ].join("\n");
}

function secaoAmbiente() {
  gradeAmb = h(
    "div",
    { class: "grade" },
    Object.entries(PRESETS_AMB).map(([k, p]) =>
      h(
        "button",
        {
          type: "button",
          class: "chip",
          "data-p": k,
          "aria-pressed": String(amb.preset === k),
          onclick: () => {
            amb = normalizaAmb(Object.assign({}, amb, { preset: k, cor: p.cor, nivel: p.nivel }));
            paraCiclo();
            salvaAmb();
            desenha();
          },
        },
        h("span", { class: "bola", style: corPreview(p) }),
        p.nome
      )
    )
  );
  const cor = h("input", { type: "color", value: amb.cor, "aria-label": "Tom do ambiente" });
  cor.addEventListener("input", () => {
    amb.cor = cor.value;
    amb.preset = "personalizado";
    paraCiclo();
    atualizaMarcados();
    salvaAmb();
  });
  return [
    h("h2", { text: "Ambiente desta cena" }),
    gradeAmb,
    h("div", { class: "linha" }, h("span", { class: "rot", text: "Tom" }), cor),
    faixa("Claridade", amb.nivel, 0, 1, 0.01, (v) => q(v * 100, 0) + "%", (v) => {
      amb.nivel = v;
      amb.preset = "personalizado";
      paraCiclo();
      atualizaMarcados();
      salvaAmb();
    }),
    faixa("Transição", amb.transicao, 0, 15, 0.5, (v) => q(v) + " s", (v) => {
      amb.transicao = v;
      salvaAmb();
    }),
    h("p", { class: "nota", text: "Todos na sala veem a mudança, com a transição suave. Escolher um ambiente aqui interrompe o ciclo do dia." }),
    ...secaoCiclo(),
    h("h2", { text: "Luzes" }),
    faixa("Força das luzes", amb.ganho, 0, 2, 0.05, (v) => q(v * 100, 0) + "%", (v) => {
      amb.ganho = v;
      salvaAmb();
    }),
    marca("Luzes do Dynamic Fog também iluminam", amb.dfLuzes, (v) => {
      amb.dfLuzes = v;
      salvaAmb();
    }),
    escolha("Sombras", amb.qualidade, { alta: "Suaves (mais bonitas)", media: "Duras (mais leves)", baixa: "Sem sombras (o mais leve)" }, (v) => {
      amb.qualidade = v;
      salvaAmb();
    }),
  ];
}

// ---------- Ciclo do dia ----------
let cicloBox = null;
let leitura = null;
let barra = null;
let inicioEscolhido = null;
let cicloTimer = null;

function mudaCiclo(novo) {
  amb = normalizaAmb(Object.assign({}, amb, { ciclo: Object.assign({}, amb.ciclo, novo) }));
  salvaJa();
  desenhaCiclo();
}

function mmss(seg) {
  const s = Math.max(0, Math.round(seg));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function secaoCiclo() {
  cicloBox = h("div");
  desenhaCiclo();
  clearInterval(cicloTimer);
  cicloTimer = setInterval(atualizaLeitura, 1000);
  return [h("h2", { text: "Ciclo do dia" }), cicloBox];
}

function desenhaCiclo() {
  if (!cicloBox) return;
  const c = amb.ciclo;
  const n = c.fases.length;
  const chips = h(
    "div",
    { class: "grade" },
    Object.entries(PRESETS_AMB).map(([k, p]) =>
      h(
        "button",
        {
          type: "button",
          class: "chip",
          "aria-pressed": String(c.fases.includes(k)),
          title: c.fases.includes(k) ? "Tirar do ciclo" : "Pôr no ciclo",
          onclick: () => {
            const tem = c.fases.includes(k);
            const novas = Object.keys(PRESETS_AMB).filter((f) => (f === k ? !tem : c.fases.includes(f)));
            if (novas.length < 2) {
              OBR.notification.show("O ciclo precisa de pelo menos duas fases.", "WARNING");
              return;
            }
            mudaCiclo({ fases: novas });
          },
        },
        h("span", { class: "bola", style: corPreview(p) }),
        p.nome
      )
    )
  );
  const duracao = faixa("Um dia dura", c.minutos, 1, 60, 1, (v) => q(v, 0) + " min", (v) => {
    const extra = amb.ciclo.estado === "rodando" ? { ancora: ancoraPara(fracaoCiclo(amb.ciclo, Date.now()), v, Date.now()) } : {};
    amb = normalizaAmb(Object.assign({}, amb, { ciclo: Object.assign({}, amb.ciclo, { minutos: v }, extra) }));
    salvaAmb();
    atualizaLeitura();
  });
  if (!c.fases.includes(inicioEscolhido)) inicioEscolhido = c.fases[0];
  const inicio = escolha("Começar em", inicioEscolhido, Object.fromEntries(c.fases.map((f) => [f, PRESETS_AMB[f].nome])), (v) => (inicioEscolhido = v));
  const bt = (texto, f, cheio) => h("button", { type: "button", class: "bt" + (cheio ? " cheio" : ""), text: texto, onclick: f });
  const proxima = () => {
    const fr = fracaoCiclo(amb.ciclo, Date.now());
    const nf = ((Math.floor(fr * n + 1e-9) + 1) % n) / n;
    if (amb.ciclo.estado === "rodando") mudaCiclo({ ancora: ancoraPara(nf, amb.ciclo.minutos, Date.now()) });
    else mudaCiclo({ pausa: nf });
  };
  const parar = () => {
    const a = ambienteDoCiclo(amb.ciclo, Date.now());
    const p = PRESETS_AMB[a.mistura > 0.5 ? a.proxima : a.fase];
    amb = normalizaAmb(Object.assign({}, amb, { preset: a.mistura > 0.5 ? a.proxima : a.fase, cor: p.cor, nivel: p.nivel, ciclo: Object.assign({}, amb.ciclo, { estado: "parado" }) }));
    salvaJa();
    desenha();
  };
  let botoes;
  if (c.estado === "parado") {
    botoes = [
      bt("Começar o ciclo", () => mudaCiclo({ estado: "rodando", ancora: ancoraPara(c.fases.indexOf(inicioEscolhido) / n, c.minutos, Date.now()) }), true),
    ];
  } else if (c.estado === "rodando") {
    botoes = [bt("Pausar", () => mudaCiclo({ estado: "pausado", pausa: fracaoCiclo(amb.ciclo, Date.now()) })), bt("Próxima fase", proxima), bt("Parar", parar)];
  } else {
    botoes = [bt("Continuar", () => mudaCiclo({ estado: "rodando", ancora: ancoraPara(amb.ciclo.pausa, amb.ciclo.minutos, Date.now()) }), true), bt("Próxima fase", proxima), bt("Parar", parar)];
  }
  leitura = h("p", { class: "nota" });
  barra = h("div", { class: "barra" }, h("span"));
  cicloBox.replaceChildren(
    h("p", { class: "nota", text: "O dia passa pelas fases marcadas, nesta ordem, e volta ao começo. Cada fase fica um tempo parada e depois vira a próxima devagar." }),
    chips,
    duracao,
    c.estado === "parado" ? inicio : null,
    h("div", { class: "fila" }, ...botoes),
    leitura,
    barra
  );
  atualizaLeitura();
}

function atualizaLeitura() {
  if (!leitura || !leitura.isConnected) return;
  const c = amb.ciclo;
  const n = c.fases.length;
  if (c.estado === "parado") {
    leitura.textContent = `Parado. Um dia inteiro leva ${q(c.minutos, 0)} min; cada fase, cerca de ${q(c.minutos / n, 1)} min.`;
    barra.firstChild.style.width = "0%";
    return;
  }
  const a = ambienteDoCiclo(c, Date.now());
  const nomeA = PRESETS_AMB[a.fase].nome;
  const nomeB = PRESETS_AMB[a.proxima].nome;
  const k = Math.floor(a.fracao * n + 1e-9);
  const falta = (((k + 1) / n - a.fracao) * c.minutos * 60);
  const agora = a.mistura > 0.02 ? `${nomeA} virando ${nomeB}` : nomeA;
  leitura.textContent = `${c.estado === "pausado" ? "Pausado" : "Agora"}: ${agora} · ${nomeB} em ${mmss(falta)}`;
  barra.firstChild.style.width = (a.fracao * 100).toFixed(1) + "%";
}

function secaoTela() {
  const local = lerLocal();
  const grava = (k, v) => {
    const l = lerLocal();
    l[k] = v;
    gravaLocal(l); // o motor desta tela ouve a mudança e se ajusta
  };
  return [
    h("h2", { text: "Só nesta tela" }),
    marca("Efeito de luz ligado", local.ligado, (v) => grava("ligado", v)),
    papel === "GM"
      ? faixa("Mestre vê mais claro", local.mestreClaro, 0, 0.8, 0.05, (v) => q(v * 100, 0) + "%", (v) => grava("mestreClaro", v))
      : null,
    escolha("Qualidade", local.qualidade, { auto: "A da cena", alta: "Sombras suaves", media: "Sombras duras", baixa: "Sem sombras" }, (v) => grava("qualidade", v)),
    marca("Luz acompanha o arraste (experimental)", local.rastro, (v) => grava("rastro", v)),
    h("p", { class: "nota", text: "Desligado, a luz anda até o token quando você solta, sem efeitos extras. Ligue só para testar." }),
    papel === "GM"
      ? h(
          "details",
          null,
          h("summary", { text: "Avançado" }),
          escolha("Camada", local.camada, { ATTACHMENT: "Acima dos tokens (padrão)", MAP: "Só no mapa" }, (v) => grava("camada", v)),
          marca("Efeito só dentro do retângulo do mapa", local.limiteMapa, (v) => grava("limiteMapa", v)),
          h("p", { class: "nota", text: "Use “Só no mapa” se o escurecimento aparecer como um véu cinza por cima de tudo em vez de escurecer o mapa." })
        )
      : null,
  ];
}

function desenha() {
  document.getElementById("sub").textContent = papel === "GM" ? "mestre" : "jogador";
  if (!pronta) {
    raiz.replaceChildren(h("p", { class: "nota", text: "Abra uma cena para usar a Luz DI." }), ...secaoTela());
    return;
  }
  listaBox = h("div", { class: "lista" });
  const partes = [];
  if (papel === "GM") {
    partes.push(...secaoAmbiente());
    partes.push(h("h2", { text: "Luzes da cena" }), listaBox);
  } else {
    partes.push(h("p", { class: "nota", text: "O mestre controla a luz da cena. Aqui você ajusta só o desempenho na sua tela." }));
  }
  partes.push(...secaoTela());
  const local = lerLocal();
  partes.push(
    h(
      "details",
      null,
      h("summary", { text: "Diagnóstico" }),
      diagBox,
      h("div", { class: "fila" }, h("button", { type: "button", class: "bt", text: "Copiar relatório", onclick: copia })),
      marca("Mostrar marcadores do rastro (teste)", Boolean(local.depurar), (v) => {
        const l = lerLocal();
        l.depurar = v;
        gravaLocal(l);
      }),
      h("p", { class: "nota", text: "Com os marcadores ligados, selecione um token com luz e arraste: o anel vermelho fica onde a luz estava e o verde deve acompanhar o token. Só aparece na sua tela." })
    )
  );
  raiz.replaceChildren(...partes);
  desenhaLista();
  mostraDiag();
}

async function copia() {
  const txt = diagBox.textContent;
  try {
    await navigator.clipboard.writeText(txt);
    OBR.notification.show("Relatório copiado.", "SUCCESS");
  } catch (e) {
    const sel = window.getSelection();
    const r = document.createRange();
    r.selectNodeContents(diagBox);
    sel.removeAllRanges();
    sel.addRange(r);
    OBR.notification.show("Não deu para copiar sozinho: o texto ficou selecionado, aperte Ctrl+C.", "WARNING");
  }
}
