// Roda escondido para todos na sala: cria o menu do token (só o mestre vê) e mostra para a mesa as rolagens que o mestre revela.
import OBR from "./obr.js?v=3";
import { ID, META, SOLTO, CANAL, K, NOME_TOKEN, ler, grava, quadradosDoToken } from "./comum.js?v=3";

const url = (arq) => new URL(arq, location.href).href;

OBR.onReady(() => {
  const icones = [];
  for (const camada of ["CHARACTER", "MOUNT"]) {
    icones.push({
      icon: url("ligar.svg"), label: "Ligar ao bestiário",
      filter: { roles: ["GM"], every: [{ key: "type", value: "IMAGE" }, { key: "layer", value: camada }, { key: ["metadata", META], value: undefined }] },
    });
  }
  for (const camada of ["CHARACTER", "MOUNT"]) {
    icones.push({
      icon: url("ficha.svg"), label: "Ficha do bestiário",
      filter: { roles: ["GM"], every: [{ key: "type", value: "IMAGE" }, { key: "layer", value: camada }, { key: ["metadata", META], value: undefined, operator: "!=" }] },
    });
  }
  OBR.contextMenu.create({
    id: ID + "/menu",
    icons: icones,
    onClick() {
      grava(K.abrir, Date.now());
      OBR.action.open();
    },
  });

  ligaSozinho();

  OBR.broadcast.onMessage(CANAL, (ev) => {
    const d = ev && ev.data;
    if (!d || typeof d.texto !== "string") return;
    const texto = d.texto.slice(0, 200);
    OBR.notification.show("🎲 " + texto, "INFO");
    const lista = ler(K.mesa, []);
    lista.unshift({ texto, hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) });
    grava(K.mesa, lista.slice(0, 30));
  });
});

// Só no computador do mestre: o token que entra na cena com nome de ser (ex.: "B04-1 · Umbrafavo") já se liga ao ser,
// guardando o tamanho com que chegou. O mestre pode desligar; aí ele fica solto.
async function ligaSozinho() {
  if ((await OBR.player.getRole()) !== "GM") return;
  let ocupado = false;
  const confere = async (lista) => {
    if (ocupado) return;
    const novos = new Map();
    for (const i of lista) {
      if (i.type !== "IMAGE" || (i.layer !== "CHARACTER" && i.layer !== "MOUNT")) continue;
      if (!i.metadata || i.metadata[META] || i.metadata[SOLTO]) continue;
      const m = (i.name || "").match(NOME_TOKEN);
      if (!m) continue;
      const q = quadradosDoToken(i);
      novos.set(i.id, { ser: m[1], barras: {}, estados: [], quadrados: q ? Math.max(1, Math.round(q)) : undefined });
    }
    if (!novos.size) return;
    ocupado = true;
    try {
      await OBR.scene.items.updateItems((i) => novos.has(i.id), (its) => {
        for (const it of its) if (!it.metadata[META] && !it.metadata[SOLTO]) it.metadata[META] = novos.get(it.id);
      });
    } catch (e) { /* a cena pode ter fechado no meio */ }
    ocupado = false;
  };
  const daCena = async () => { try { if (await OBR.scene.isReady()) confere(await OBR.scene.items.getItems()); } catch (e) { /* sem cena */ } };
  OBR.scene.items.onChange(confere);
  OBR.scene.onReadyChange((pronta) => { if (pronta) daCena(); });
  daCena();
}
