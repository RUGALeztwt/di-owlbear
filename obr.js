// O kit oficial do Owlbear Rodeo (SDK), carregado de uma CDN. Se a primeira falhar, tenta a segunda.
let mod;
try {
  mod = await import("https://esm.sh/@owlbear-rodeo/sdk@3.1.0");
} catch (e) {
  mod = await import("https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm");
}
const OBR = mod.default;
// Se o aviso de "pronto" do Owlbear chegou antes do kit, entrega de novo agora que o kit está ouvindo.
const fila = window.__obrFila || [];
if (window.__obrGuarda) window.removeEventListener("message", window.__obrGuarda);
window.__obrFila = [];
if (!OBR.isReady) {
  for (const m of fila) {
    if (m.data && m.data.id === "OBR_READY") window.dispatchEvent(new MessageEvent("message", { data: m.data, origin: m.origin }));
  }
}
export const sdk = mod;
export default OBR;
