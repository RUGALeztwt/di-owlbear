// O kit oficial do Owlbear Rodeo (SDK), carregado de uma CDN. Se a primeira falhar, tenta a segunda.
let mod;
try {
  mod = await import("https://esm.sh/@owlbear-rodeo/sdk@3.1.0");
} catch (e) {
  mod = await import("https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm");
}
export default mod.default;
