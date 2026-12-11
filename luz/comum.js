// Pedaços de interface que o menu e o painel usam.
export function h(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "value") e.value = v;
    else if (k === "checked") e.checked = Boolean(v);
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of filhos.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

// Uma linha com rótulo, controle deslizante e o valor ao lado.
export function faixa(rotulo, valor, min, max, passo, fmt, aoMudar) {
  const saida = h("output", { text: fmt(valor) });
  const ent = h("input", { type: "range", min, max, step: passo, value: valor, "aria-label": rotulo });
  ent.addEventListener("input", () => {
    const v = Number(ent.value);
    saida.textContent = fmt(v);
    aoMudar(v);
  });
  const linha = h("div", { class: "linha" }, h("span", { class: "rot", text: rotulo }), ent, saida);
  linha.controle = ent;
  linha.saida = saida;
  return linha;
}

export function marca(rotulo, valor, aoMudar) {
  const ent = h("input", { type: "checkbox", checked: valor });
  ent.addEventListener("change", () => aoMudar(ent.checked));
  return h("label", { class: "marca" }, ent, h("span", { text: rotulo }));
}

export function escolha(rotulo, valor, opcoes, aoMudar) {
  const sel = h("select", { "aria-label": rotulo }, Object.entries(opcoes).map(([v, t]) => h("option", { value: v, text: t })));
  sel.value = valor;
  sel.addEventListener("change", () => aoMudar(sel.value));
  return h("div", { class: "linha" }, h("span", { class: "rot", text: rotulo }), sel);
}

export function aplicaTema(t) {
  document.documentElement.classList.toggle("claro", Boolean(t && t.mode === "LIGHT"));
  if (t && t.primary && t.primary.main) document.documentElement.style.setProperty("--destaque", t.primary.main);
}

export const q = (n, casas = 1) => (Math.round(n * 10 ** casas) / 10 ** casas).toLocaleString("pt-BR");
