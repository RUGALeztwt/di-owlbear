// O menu do botão direito: ajusta a luz do(s) token(s) selecionado(s).
import OBR from "./obr.js?v=2";
import { K_LUZ, K_DF, PRESETS_LUZ, ANIMACOES, normalizaLuz, luzDynamicFog } from "./nucleo.js?v=2";
import { h, faixa, marca, escolha, aplicaTema, q } from "./comum.js?v=2";

const raiz = document.getElementById("conteudo");
let ids = [];
let cfg = null;
let dpi = 150;
let timer = null;

OBR.onReady(async () => {
  try {
    aplicaTema(await OBR.theme.getTheme());
    OBR.theme.onChange(aplicaTema);
    dpi = await OBR.scene.grid.getDpi();
    ids = (await OBR.player.getSelection()) || [];
    const itens = ids.length ? await OBR.scene.items.getItems(ids) : [];
    const com = itens.find((i) => i.metadata && i.metadata[K_LUZ]);
    cfg = normalizaLuz(com ? com.metadata[K_LUZ] : {});
    desenha(itens.length);
  } catch (e) {
    raiz.textContent = "Não consegui abrir a luz: " + (e && e.message ? e.message : e);
  }
});

function salva() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const base = Object.assign({}, cfg);
    delete base.nome;
    await OBR.scene.items.updateItems(ids, (ds) => {
      for (const d of ds) {
        const antes = d.metadata[K_LUZ] || {};
        const c = Object.assign({}, base);
        if (c.nevoa !== "nao") {
          d.metadata[K_DF] = luzDynamicFog(c, dpi); // a névoa do Dynamic Fog abre do mesmo tamanho
          c.dfPorLuzDI = true;
        } else {
          if (antes.dfPorLuzDI) delete d.metadata[K_DF];
          c.dfPorLuzDI = false;
        }
        d.metadata[K_LUZ] = c;
      }
    });
  }, 120);
}

function muda(chave, valor) {
  cfg[chave] = valor;
  salva();
}

async function remove() {
  clearTimeout(timer);
  await OBR.scene.items.updateItems(ids, (ds) => {
    for (const d of ds) {
      const antes = d.metadata[K_LUZ] || {};
      if (antes.dfPorLuzDI) delete d.metadata[K_DF];
      delete d.metadata[K_LUZ];
    }
  });
  raiz.replaceChildren(h("p", { class: "nota", text: "Luz removida. Para acender de novo, use Acender luz no botão direito." }));
}

function desenha(n) {
  const fmtQ = (v) => q(v) + " q";
  const presets = h(
    "div",
    { class: "grade" },
    Object.entries(PRESETS_LUZ).map(([k, p]) =>
      h(
        "button",
        {
          type: "button",
          class: "chip",
          "aria-pressed": String(cfg.preset === k),
          onclick: () => {
            const manter = { nevoa: cfg.nevoa, sombras: cfg.sombras, suave: cfg.suave, direcao: cfg.direcao, ligada: cfg.ligada };
            cfg = normalizaLuz(Object.assign({}, p, manter, { preset: k }));
            salva();
            desenha(n);
          },
        },
        h("span", { class: "bola", style: `background:${p.cor}` }),
        p.nome
      )
    )
  );

  const forte = faixa("Luz forte até", cfg.forte, 0, cfg.raio, 0.5, fmtQ, (v) => muda("forte", v));
  const alcance = faixa("Alcance", cfg.raio, 0.5, 30, 0.5, fmtQ, (v) => {
    cfg.raio = v;
    if (cfg.forte > v) cfg.forte = v;
    forte.controle.max = String(v);
    forte.controle.value = String(cfg.forte);
    forte.saida.textContent = fmtQ(cfg.forte);
    salva();
  });

  const cor = h("input", { type: "color", value: cfg.cor, "aria-label": "Cor da luz" });
  cor.addEventListener("input", () => {
    cfg.cor = cor.value;
    cfg.preset = "personalizada";
    salva();
  });

  const cone = h("div", { class: cfg.cone >= 360 ? "esconde" : "" },
    faixa("Abertura", cfg.cone >= 360 ? 60 : cfg.cone, 10, 180, 5, (v) => q(v, 0) + "°", (v) => muda("cone", v)),
    faixa("Direção", ((cfg.direcao % 360) + 360) % 360, 0, 359, 1, (v) => q(v, 0) + "°", (v) => muda("direcao", v)),
    h("p", { class: "nota", text: "A direção soma com a rotação do token: gire o token e a luz gira junto." })
  );
  const formato = escolha("Formato", cfg.cone >= 360 ? "circulo" : "cone", { circulo: "Círculo", cone: "Cone (lanterna)" }, (v) => {
    cfg.cone = v === "cone" ? 60 : 360;
    salva();
    desenha(n);
  });

  raiz.replaceChildren(
    n > 1 ? h("p", { class: "nota", text: `Mudando a luz de ${n} itens ao mesmo tempo.` }) : null,
    marca("Acesa", cfg.ligada, (v) => muda("ligada", v)),
    h("h2", { text: "Tipo" }),
    presets,
    h("h2", { text: "Luz" }),
    h("div", { class: "linha" }, h("span", { class: "rot", text: "Cor" }), cor),
    alcance,
    forte,
    faixa("Intensidade", cfg.intensidade, 0, 2.5, 0.05, (v) => q(v, 2), (v) => muda("intensidade", v)),
    faixa("Brilho no centro", cfg.brilho, 0, 1.5, 0.05, (v) => q(v, 2), (v) => muda("brilho", v)),
    h("h2", { text: "Movimento" }),
    escolha("Animação", cfg.animacao, ANIMACOES, (v) => muda("animacao", v)),
    faixa("Força", cfg.forca, 0, 1, 0.05, (v) => q(v * 100, 0) + "%", (v) => muda("forca", v)),
    faixa("Velocidade", cfg.velocidade, 0.1, 3, 0.05, (v) => q(v, 2) + "×", (v) => muda("velocidade", v)),
    h("h2", { text: "Formato e sombras" }),
    formato,
    cone,
    marca("Respeitar paredes (as do Dynamic Fog)", cfg.sombras, (v) => muda("sombras", v)),
    marca("Sombra com borda suave", cfg.suave, (v) => muda("suave", v)),
    h("h2", { text: "Névoa" }),
    escolha("Névoa", cfg.nevoa, { nao: "Não mexe na névoa", PRIMARY: "Revela a névoa (personagem)", SECONDARY: "Aparece quando alguém vê (objeto)" }, (v) => muda("nevoa", v)),
    h("p", { class: "nota", text: "A névoa precisa do Dynamic Fog ligado na sala. A Luz DI ajusta a luz dele para o mesmo alcance e formato." }),
    h("div", { class: "fila" }, h("button", { type: "button", class: "bt perigo", onclick: remove, text: "Remover luz" }))
  );
}
