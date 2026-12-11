// O motor da Luz DI: roda escondido em cada tela da sala (mestre e jogadores).
// Lê as luzes dos itens, as paredes do Dynamic Fog e o ambiente da cena, e mantém um efeito local
// (só desta tela) que escurece e ilumina o mapa. Recebe o OBR de fora para dar para testar sem o Owlbear.
import { ID, K_LUZ, K_AMB, K_EFEITO, K_ESTADO, K_LOCAL, lerLocal, normalizaLuz, PRESETS_LUZ } from "./nucleo.js?v=1";
import { planejaCena } from "./calculo.js?v=1";
import { MAX_LUZES } from "./shader.js?v=1";

const Z_TOPO = 9e14; // fica acima de tudo na camada escolhida
const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });

export function iniciarMotor(OBR, sdk, opcoes = {}) {
  const url = opcoes.url || ((arq) => new URL(arq, location.href).href);
  const armazena = opcoes.armazena || ((k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} });
  const agora = opcoes.agora || (() => performance.now());
  const S = { memoria: new Map(), itens: [], paredes: [], assinParedes: "", meta: {}, dpi: 150, papel: "PLAYER", local: lerLocal(), vista: null, orcamento: opcoes.orcamento || orcamentoGPU() };
  let efeito = null; // { id, chave, camada }
  let plano = null;
  let ambMostrado = null;
  let ambAlvoAnterior = null;
  let trans = null; // { de, para, ini, dur }
  let timer = null;
  let ocupado = false;
  let denovo = false;
  let desligas = [];
  const diag = { eventosItens: 0, aplicacoes: 0, compilacoes: 0, erros: [], iniciado: new Date().toISOString() };

  function registraErro(e) {
    const t = String((e && e.message) || e).slice(0, 300);
    diag.erros.unshift(new Date().toLocaleTimeString("pt-BR") + " · " + t);
    diag.erros = diag.erros.slice(0, 5);
    publicaEstado();
  }

  function publicaEstado() {
    armazena(K_ESTADO, {
      hora: Date.now(),
      papel: S.papel,
      cena: Boolean(desligas.length),
      efeito: Boolean(efeito),
      camada: efeito ? efeito.camada : S.local.camada,
      chave: efeito ? efeito.chave : "",
      orcamento: S.orcamento,
      resumo: plano ? plano.resumo : null,
      ...diag,
    });
  }

  // ---------- o ciclo: algo mudou → planeja → aplica no efeito ----------
  function agenda() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      aplica();
    }, 16);
  }

  async function aplica() {
    if (ocupado) {
      denovo = true;
      return;
    }
    ocupado = true;
    try {
      plano = planejaCena({ itens: S.itens, paredesLocais: S.paredes, metaCena: S.meta, dpi: S.dpi, papel: S.papel, local: S.local, vista: S.vista, orcamento: S.orcamento, memoria: S.memoria });
      diag.aplicacoes++;
      if (!plano.ativo) {
        await removeEfeito();
      } else {
        // O ambiente muda devagar (transição) em vez de pular.
        const alvo = plano.ambAlvo;
        if (!ambMostrado) ambMostrado = alvo.slice();
        if (!ambAlvoAnterior || alvo.some((v, i) => Math.abs(v - ambAlvoAnterior[i]) > 1e-4)) {
          if (ambAlvoAnterior && plano.transicao > 0) trans = { de: ambMostrado.slice(), para: alvo.slice(), ini: agora(), dur: plano.transicao * 1000 };
          else ambMostrado = alvo.slice();
          ambAlvoAnterior = alvo.slice();
        }
        await escreveEfeito();
        if (trans) tique();
      }
    } catch (e) {
      registraErro(e);
    } finally {
      ocupado = false;
      publicaEstado();
      if (denovo) {
        denovo = false;
        agenda();
      }
    }
  }

  function uniformsComAmb() {
    return plano.uniforms.map((u) => (u.name === "amb" ? { name: "amb", value: v3(ambMostrado) } : u));
  }

  async function escreveEfeito() {
    const camada = S.local.camada === "MAP" ? "MAP" : "ATTACHMENT";
    if (efeito && efeito.camada !== camada) await removeEfeito();
    const uniforms = uniformsComAmb();
    if (!efeito) {
      const item = sdk
        .buildEffect()
        .effectType("VIEWPORT")
        .sksl(plano.sksl)
        .uniforms(uniforms)
        .blendMode("HARD_LIGHT")
        .layer(camada)
        .zIndex(Z_TOPO)
        .disableAutoZIndex(true)
        .locked(true)
        .disableHit(true)
        .name("Luz DI")
        .metadata({ [K_EFEITO]: true })
        .build();
      await OBR.scene.local.addItems([item]);
      efeito = { id: item.id, chave: plano.chave, camada };
      diag.compilacoes++;
      return;
    }
    const mudouShader = efeito.chave !== plano.chave;
    const sksl = plano.sksl;
    await OBR.scene.local.updateItems(
      [efeito.id],
      (ds) => {
        for (const d of ds) {
          if (mudouShader) d.sksl = sksl;
          d.uniforms = uniforms;
        }
      },
      !mudouShader
    );
    if (mudouShader) {
      efeito.chave = plano.chave;
      diag.compilacoes++;
    }
  }

  async function removeEfeito() {
    if (!efeito) return;
    const id = efeito.id;
    efeito = null;
    try {
      await OBR.scene.local.deleteItems([id]);
    } catch (e) {}
  }

  // Transição do ambiente: atualiza só a luz ambiente, umas 20 vezes por segundo.
  let tiqueAtivo = false;
  function tique() {
    if (tiqueAtivo) return;
    tiqueAtivo = true;
    const passo = async () => {
      if (!trans || !efeito || !plano) {
        tiqueAtivo = false;
        return;
      }
      const t = Math.min(1, (agora() - trans.ini) / trans.dur);
      const e = t * t * (3 - 2 * t);
      ambMostrado = trans.de.map((v, i) => v + (trans.para[i] - v) * e);
      if (t >= 1) trans = null;
      try {
        const amb = v3(ambMostrado);
        await OBR.scene.local.updateItems(
          [efeito.id],
          (ds) => {
            for (const d of ds) {
              const u = d.uniforms.find((x) => x.name === "amb");
              if (u) u.value = amb;
            }
          },
          true
        );
      } catch (err) {
        registraErro(err);
      }
      setTimeout(passo, 50);
    };
    passo();
  }

  // ---------- paredes do Dynamic Fog (itens locais WALL) ----------
  function assinatura(ws) {
    let s = "";
    for (const w of ws) {
      const p = w.points || [];
      const a = p[0] || { x: 0, y: 0 };
      const b = p[p.length - 1] || { x: 0, y: 0 };
      s += w.id + ":" + p.length + ":" + a.x + "," + a.y + ":" + b.x + "," + b.y + ":" + w.position.x + "," + w.position.y + ":" + w.rotation + ";";
    }
    return s;
  }

  function aceitaParedes(locais) {
    const ws = locais.filter((i) => i.type === "WALL");
    const a = assinatura(ws);
    if (a === S.assinParedes) return false;
    S.paredes = ws;
    S.assinParedes = a;
    return true;
  }

  // ---------- liga e desliga junto com a cena ----------
  async function liga() {
    desligaOuvintes();
    try {
      const [itens, locais, meta, dpi] = await Promise.all([OBR.scene.items.getItems(), OBR.scene.local.getItems(), OBR.scene.getMetadata(), OBR.scene.grid.getDpi()]);
      const velhos = locais.filter((i) => i.metadata && i.metadata[K_EFEITO]).map((i) => i.id);
      if (velhos.length) await OBR.scene.local.deleteItems(velhos);
      efeito = null;
      ambMostrado = null;
      ambAlvoAnterior = null;
      trans = null;
      S.itens = itens;
      S.meta = (meta && meta[K_AMB]) || {};
      S.dpi = dpi || 150;
      aceitaParedes(locais);
      desligas.push(
        OBR.scene.items.onChange((l) => {
          S.itens = l;
          diag.eventosItens++;
          agenda();
        })
      );
      desligas.push(OBR.scene.local.onChange((l) => aceitaParedes(l) && agenda()));
      desligas.push(
        OBR.scene.onMetadataChange((m) => {
          S.meta = (m && m[K_AMB]) || {};
          agenda();
        })
      );
      desligas.push(
        OBR.scene.grid.onChange((g) => {
          if (g && g.dpi && g.dpi !== S.dpi) {
            S.dpi = g.dpi;
            agenda();
          }
        })
      );
      agenda();
    } catch (e) {
      registraErro(e);
    }
  }

  function desligaOuvintes() {
    for (const d of desligas) {
      try {
        d();
      } catch (e) {}
    }
    desligas = [];
  }

  function desliga() {
    desligaOuvintes();
    efeito = null; // os itens locais somem com a cena
    S.itens = [];
    S.paredes = [];
    S.assinParedes = "";
    publicaEstado();
  }

  // ---------- menu do botão direito (só o mestre) ----------
  function criaMenus() {
    OBR.contextMenu.create({
      id: ID + "/acender",
      icons: [
        {
          icon: url("acender.svg"),
          label: "Acender luz",
          filter: { roles: ["GM"], every: [{ key: "type", value: "IMAGE" }, { key: ["metadata", K_LUZ], value: undefined }] },
        },
      ],
      async onClick(ctx) {
        const cfg = normalizaLuz({ preset: "tocha", ...PRESETS_LUZ.tocha });
        delete cfg.nome;
        await OBR.scene.items.updateItems(
          ctx.items.map((i) => i.id),
          (ds) => {
            for (const d of ds) d.metadata[K_LUZ] = cfg;
          }
        );
        OBR.notification.show("Luz acesa. Para mudar cor, tamanho e animação, clique de novo com o botão direito em Ajustar luz.", "SUCCESS");
      },
    });
    OBR.contextMenu.create({
      id: ID + "/ajustar",
      icons: [
        {
          icon: url("ajustar.svg"),
          label: "Ajustar luz",
          filter: { roles: ["GM"], every: [{ key: "type", value: "IMAGE" }, { key: ["metadata", K_LUZ], value: undefined, operator: "!=" }] },
        },
      ],
      embed: { url: url("menu.html"), height: 420 },
    });
  }

  // Com mais luzes do que o efeito aguenta, as que aparecem na tela têm prioridade.
  async function olhaVista() {
    try {
      if (!plano || plano.resumo.luzesNaCena <= MAX_LUZES) return;
      const [w, h, esc] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight(), OBR.viewport.getScale()]);
      const c = await OBR.viewport.inverseTransformPoint({ x: w / 2, y: h / 2 });
      const v = { cx: c.x, cy: c.y, w: w / esc, h: h / esc };
      if (!S.vista || Math.abs(v.cx - S.vista.cx) + Math.abs(v.cy - S.vista.cy) > 50 || Math.abs(v.w - S.vista.w) > 50) {
        S.vista = v;
        agenda();
      }
    } catch (e) {}
  }

  OBR.onReady(async () => {
    try {
      S.papel = await OBR.player.getRole();
    } catch (e) {}
    OBR.player.onChange((p) => {
      if (p && p.role && p.role !== S.papel) {
        S.papel = p.role;
        agenda();
      }
    });
    criaMenus(); // o filtro do menu já esconde dos jogadores
    OBR.scene.onReadyChange((pronta) => (pronta ? liga() : desliga()));
    if (await OBR.scene.isReady()) liga();
    setInterval(olhaVista, 2000);
    publicaEstado();
  });

  // O painel (outra janela da mesma extensão) avisa por aqui quando o usuário muda um ajuste desta tela.
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("storage", (e) => {
      if (e.key === K_LOCAL) {
        S.local = lerLocal();
        agenda();
      }
    });
  }

  return { agenda, estado: S, diag, aplica, liga, desliga };
}

// Quantos vec3 o efeito pode usar nesta placa de vídeo (guarda folga para o que a própria Skia usa).
function orcamentoGPU() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    const v = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS);
    return Math.max(100, Math.min(600, Math.floor(v * 0.55)));
  } catch (e) {
    return 200;
  }
}
