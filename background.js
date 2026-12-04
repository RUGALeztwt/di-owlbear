// Roda escondido para todos na sala: cria o menu do token (só o mestre vê) e mostra para a mesa as rolagens que o mestre revela.
import OBR from "./obr.js?v=2";
import { ID, META, CANAL, K, ler, grava } from "./comum.js?v=2";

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
