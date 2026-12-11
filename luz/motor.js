// O motor da Luz DI: roda escondido em cada tela da sala (mestre e jogadores).
// Lê as luzes dos itens, as paredes do Dynamic Fog e o ambiente da cena, e mantém os efeitos locais
// (só desta tela) que escurecem e iluminam o mapa. Recebe o OBR de fora para dar para testar sem o Owlbear.
import { ID, K_LUZ, K_AMB, K_EFEITO, K_ESTADO, K_LOCAL, lerLocal, normalizaLuz, normalizaAmb, PRESETS_LUZ, ambienteDoCiclo } from "./nucleo.js?v=3";
import { planejaCena, ambienteFinal } from "./calculo.js?v=3";
import { MAX_LUZES, gerarShaderRastro, uniformsRastro } from "./shader.js?v=3";

const Z_TOPO = 9e14; // fica acima de tudo na camada escolhida
const ARRASTE_MAX = 12; // quadrados: até onde o rastro acompanha um arraste antes de soltar
const MAX_RASTROS = 3; // tokens com rastro ao mesmo tempo (cada um custa dois efeitos na tela)
const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });

export function iniciarMotor(OBR, sdk, opcoes = {}) {
  const url = opcoes.url || ((arq) => new URL(arq, location.href).href);
  const armazena = opcoes.armazena || ((k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} });
  const agora = opcoes.agora || (() => performance.now());
  const relogio = opcoes.relogio || (() => Date.now()); // hora de verdade, igual em todas as telas (para o ciclo)
  const S = {
    memoria: new Map(), itens: [], paredes: [], assinParedes: "", meta: {}, dpi: 150, papel: "PLAYER", limites: null, assMapa: "",
    local: lerLocal(), vista: null, orcamento: opcoes.orcamento || orcamentoGPU(), selLocal: new Set(), selGrupo: new Set(),
  };
  let efeito = null; // { id, chave, camada }
  const rastros = new Map(); // id do token -> { esc, cla, H, chave }
  let plano = null;
  let ambMostrado = null; // a luz do ambiente que está na tela agora
  let ganhoMostrado = 1;
  let ambAlvoAnterior = null;
  let trans = null; // transição manual: { de, para, gde, gpara, ini, dur }
  let timer = null;
  let ocupado = false;
  let denovo = false;
  let desligas = [];
  const diag = { eventosItens: 0, aplicacoes: 0, compilacoes: 0, rastros: 0, erros: [], iniciado: new Date().toISOString() };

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
      rastrosAtivos: rastros.size,
      ...diag,
    });
  }

  function cicloDaCena() {
    const amb = normalizaAmb(S.meta);
    return amb.ciclo.estado === "parado" ? null : amb.ciclo;
  }

  // ---------- o ciclo: algo mudou → planeja → aplica nos efeitos ----------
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
      const ciclo = cicloDaCena();
      const ambRgb = ciclo ? ambienteDoCiclo(ciclo, relogio()).rgb : null;
      await atualizaLimites();
      plano = planejaCena({ itens: S.itens, paredesLocais: S.paredes, metaCena: S.meta, dpi: S.dpi, papel: S.papel, local: S.local, vista: S.vista, orcamento: S.orcamento, memoria: S.memoria, ambRgb, limites: S.limites });
      diag.aplicacoes++;
      if (!plano.ativo) {
        await removeTudo();
      } else {
        const alvo = plano.ambAlvo;
        if (!ambMostrado) {
          ambMostrado = alvo.slice();
          ganhoMostrado = plano.ganho;
        }
        const mudou = !ambAlvoAnterior || alvo.some((v, i) => Math.abs(v - ambAlvoAnterior[i]) > 1e-4);
        if (ciclo) {
          // No ciclo a mudança já é contínua: mostra direto.
          trans = null;
          ambMostrado = alvo.slice();
          ganhoMostrado = plano.ganho;
        } else if (mudou) {
          if (ambAlvoAnterior && plano.transicao > 0) {
            trans = { de: ambMostrado.slice(), para: alvo.slice(), gde: ganhoMostrado, gpara: plano.ganho, ini: agora(), dur: plano.transicao * 1000 };
          } else {
            trans = null;
            ambMostrado = alvo.slice();
            ganhoMostrado = plano.ganho;
          }
        } else if (!trans) {
          ganhoMostrado = plano.ganho;
        }
        ambAlvoAnterior = alvo.slice();
        await escreveEfeitos();
        if (trans) tique();
        if (ciclo && ciclo.estado === "rodando") ligaRelogioCiclo();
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

  // O retângulo do mapa (itens da camada MAP): fora dele os efeitos não mexem em nada.
  async function atualizaLimites() {
    const mapas = S.itens.filter((i) => i.layer === "MAP" && i.visible !== false);
    const ass = mapas
      .map((i) => [i.id, i.position.x, i.position.y, i.rotation, i.scale && i.scale.x, i.scale && i.scale.y, i.image && i.image.width, i.image && i.image.height, i.grid && i.grid.dpi].join(","))
      .join("|");
    if (ass === S.assMapa) return;
    S.assMapa = ass;
    if (!mapas.length) {
      S.limites = null;
      return;
    }
    try {
      const b = await OBR.scene.items.getItemBounds(mapas.map((i) => i.id));
      S.limites = b && b.min && b.max ? { min: b.min, max: b.max } : null;
    } catch (e) {
      S.limites = null;
    }
  }

  function trocaAmbiente(uniforms) {
    const amb = v3(ambMostrado);
    return uniforms.map((u) => {
      if (u.name === "amb") return { name: "amb", value: amb };
      if (u.name === "ajuste") return { name: "ajuste", value: { x: ganhoMostrado, y: u.value.y, z: u.value.z } };
      return u;
    });
  }

  // As luzes vizinhas que alcançam a área de um arraste (entram na conta do rastro).
  function vizinhas(i, H) {
    const l = plano.luzes[i];
    const lista = [];
    plano.luzes.forEach((o, j) => {
      if (j === i) return;
      const d = Math.hypot(o.x - l.x, o.y - l.y);
      if (d < o.raio + H) lista.push({ j, d });
    });
    lista.sort((a, b) => a.d - b.d);
    let viz = lista.slice(0, 4).map((x) => x.j);
    const custo = (js) => 14 + [i, ...js].reduce((t, j) => t + 6 + Math.ceil((plano.estrutura.paredes[j] * 4) / 3), 0);
    while (viz.length && custo(viz) > S.orcamento) viz = viz.slice(0, -1);
    return viz;
  }

  function camadaAtual() {
    return S.local.camada === "MAP" ? "MAP" : "ATTACHMENT";
  }

  async function escreveEfeitos() {
    const camada = camadaAtual();
    if (efeito && efeito.camada !== camada) await removeTudo();
    const uniforms = trocaAmbiente(plano.uniforms);
    const novos = [];
    const pendente = { efeito: null, rastros: [] }; // só vale depois que o Owlbear aceitar os itens novos
    const atualiza = new Map(); // id -> função que muda o item
    let rapido = true;

    // 1) o efeito principal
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
      novos.push(item);
      pendente.efeito = { id: item.id, chave: plano.chave, camada };
      diag.compilacoes++;
    } else {
      const mudouShader = efeito.chave !== plano.chave;
      const sksl = plano.sksl;
      atualiza.set(efeito.id, (d) => {
        if (mudouShader) d.sksl = sksl;
        d.uniforms = uniforms;
      });
      if (mudouShader) {
        efeito.chave = plano.chave;
        rapido = false;
        diag.compilacoes++;
      }
    }

    // 2) o rastro dos tokens com luz que estão selecionados (por mim ou por outro jogador)
    const sel = new Set([...S.selLocal, ...S.selGrupo]);
    const querem = new Map();
    plano.luzes.forEach((l, i) => {
      if (sel.has(l.id) && !l.travado && querem.size < MAX_RASTROS) querem.set(l.id, i);
    });
    const apagar = [];
    for (const [id, r] of rastros) {
      if (!querem.has(id)) {
        apagar.push(r.esc, r.cla);
        rastros.delete(id);
      }
    }
    const ajuste = { ganho: ganhoMostrado, pontilhado: 1 / 255 };
    for (const [id, i] of querem) {
      const l = plano.luzes[i];
      const H = l.raio + ARRASTE_MAX * S.dpi;
      const viz = vizinhas(i, H);
      const ks = [plano.estrutura.paredes[i], ...viz.map((j) => plano.estrutura.paredes[j])];
      const ls = [l, ...viz.map((j) => plano.luzes[j])];
      const chave = ks.join(",") + "|" + plano.estrutura.amostras;
      const u = uniformsRastro(ls, ks, ambMostrado, ajuste, H, plano.limites, S.local.depurar ? 0.35 * S.dpi : 0);
      const pos = { x: l.x - H, y: l.y - H };
      let r = rastros.get(id);
      if (r && (Math.abs(r.H - H) > 0.5 || r.recriar)) {
        apagar.push(r.esc, r.cla);
        rastros.delete(id);
        r = null;
      }
      if (!r) {
        const cria = (modo) =>
          sdk
            .buildEffect()
            .effectType("STANDALONE")
            .width(4 * H)
            .height(4 * H)
            .position(pos)
            .attachedTo(id)
            .disableAttachmentBehavior(["ROTATION", "SCALE", "COPY"])
            .sksl(gerarShaderRastro(ks, plano.estrutura.amostras, modo))
            .uniforms(u)
            .blendMode(modo === "escurece" ? "HARD_LIGHT" : "COLOR_DODGE")
            .layer(camada)
            .zIndex(Z_TOPO + (modo === "escurece" ? 1 : 2))
            .disableAutoZIndex(true)
            .locked(true)
            .disableHit(true)
            .name("Luz DI · rastro")
            .metadata({ [K_EFEITO]: true })
            .build();
        const esc = cria("escurece");
        const cla = cria("clareia");
        novos.push(esc, cla);
        pendente.rastros.push([id, { esc: esc.id, cla: cla.id, H, chave }]);
        diag.rastros++;
      } else {
        const mudou = r.chave !== chave;
        const amostras = plano.estrutura.amostras;
        // O Owlbear move o rastro junto com o token. Se ele parado não estiver onde a conta espera
        // (posição fixa da luz menos H), o rastro é refeito na próxima volta, em vez de desenhar no lugar errado.
        // (Logo depois de soltar o token, o Owlbear pode levar um instante para mover o rastro: só refaz
        // se a diferença durar mais de um segundo.)
        const confere = (d) => {
          const longe = d.position && Math.hypot(d.position.x - pos.x, d.position.y - pos.y) > 1;
          if (!longe) {
            r.desvioDesde = 0;
            return;
          }
          if (!r.desvioDesde) {
            r.desvioDesde = agora();
            setTimeout(agenda, 1100);
          } else if (agora() - r.desvioDesde > 1000) {
            r.recriar = true;
            diag.rastrosRefeitos = (diag.rastrosRefeitos || 0) + 1;
          }
        };
        atualiza.set(r.esc, (d) => {
          if (mudou) d.sksl = gerarShaderRastro(ks, amostras, "escurece");
          d.uniforms = u;
          confere(d);
        });
        atualiza.set(r.cla, (d) => {
          if (mudou) d.sksl = gerarShaderRastro(ks, amostras, "clareia");
          d.uniforms = u;
        });
        if (mudou) {
          r.chave = chave;
          rapido = false;
        }
      }
    }

    if (apagar.length) {
      try {
        await OBR.scene.local.deleteItems(apagar); // o Owlbear pode já ter apagado (token removido)
      } catch (e) {}
    }
    if (novos.length) {
      await OBR.scene.local.addItems(novos); // se der erro, nada fica marcado como criado e a próxima volta tenta de novo
      if (pendente.efeito) efeito = pendente.efeito;
      for (const [id, r] of pendente.rastros) rastros.set(id, r);
    }
    if (atualiza.size) {
      await OBR.scene.local.updateItems(
        [...atualiza.keys()],
        (ds) => {
          for (const d of ds) {
            const f = atualiza.get(d.id);
            if (f) f(d);
          }
        },
        rapido
      );
    }
    if ([...rastros.values()].some((r) => r.recriar)) agenda();
  }

  async function removeTudo() {
    const ids = [];
    if (efeito) ids.push(efeito.id);
    for (const r of rastros.values()) ids.push(r.esc, r.cla);
    efeito = null;
    rastros.clear();
    if (!ids.length) return;
    try {
      await OBR.scene.local.deleteItems(ids);
    } catch (e) {}
  }

  // Muda só a luz do ambiente em todos os efeitos (transições e ciclo do dia).
  async function empurraAmbiente() {
    if (!efeito) return;
    const ids = [efeito.id];
    for (const r of rastros.values()) ids.push(r.esc, r.cla);
    const amb = v3(ambMostrado);
    const g = ganhoMostrado;
    await OBR.scene.local.updateItems(
      ids,
      (ds) => {
        for (const d of ds) {
          for (const u of d.uniforms) {
            if (u.name === "amb") u.value = amb;
            else if (u.name === "ajuste") u.value = { x: g, y: u.value.y, z: u.value.z };
          }
        }
      },
      true
    );
  }

  // Transição manual do ambiente: umas 20 vezes por segundo até chegar.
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
      ganhoMostrado = trans.gde + (trans.gpara - trans.gde) * e;
      if (t >= 1) trans = null;
      try {
        await empurraAmbiente();
      } catch (err) {
        registraErro(err);
      }
      setTimeout(passo, 50);
    };
    passo();
  }

  // Ciclo do dia: recalcula a luz do ambiente 4 vezes por segundo enquanto ele roda.
  let relogioCiclo = null;
  function ligaRelogioCiclo() {
    if (relogioCiclo) return;
    relogioCiclo = setInterval(async () => {
      const ciclo = cicloDaCena();
      if (!ciclo || ciclo.estado !== "rodando" || !efeito) {
        clearInterval(relogioCiclo);
        relogioCiclo = null;
        return;
      }
      try {
        const amb = normalizaAmb(S.meta);
        const fin = ambienteFinal(ambienteDoCiclo(ciclo, relogio()).rgb, amb, S.papel, S.local);
        ambMostrado = fin.ambAlvo;
        ganhoMostrado = fin.ganho;
        ambAlvoAnterior = fin.ambAlvo.slice();
        await empurraAmbiente();
      } catch (err) {
        registraErro(err);
      }
    }, 250);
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
      rastros.clear();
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
    rastros.clear();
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

  const mesmo = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

  OBR.onReady(async () => {
    try {
      S.papel = await OBR.player.getRole();
      S.selLocal = new Set((await OBR.player.getSelection()) || []);
    } catch (e) {}
    OBR.player.onChange((p) => {
      if (!p) return;
      let muda = false;
      if (p.role && p.role !== S.papel) {
        S.papel = p.role;
        muda = true;
      }
      const s = new Set(p.selection || []);
      if (!mesmo(s, S.selLocal)) {
        S.selLocal = s;
        muda = true;
      }
      if (muda) agenda();
    });
    try {
      const ps = await OBR.party.getPlayers();
      S.selGrupo = new Set(ps.flatMap((p) => p.selection || []));
    } catch (e) {}
    OBR.party.onChange((ps) => {
      const s = new Set((ps || []).flatMap((p) => p.selection || []));
      if (!mesmo(s, S.selGrupo)) {
        S.selGrupo = s;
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

  return { agenda, estado: S, diag, aplica, liga, desliga, rastros };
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
