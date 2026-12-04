/*MOTOR-INICIO*/
const Motor = (() => {
  const FACES = [2, 3, 4, 6, 8, 10, 12, 20];
  const GATILHOS_DADO = ['maximo', 'minimo', 'igual', 'acima', 'abaixo'];
  const GATILHOS_ROLAGEM = ['soma', 'sempre', 'iguais'];
  const EFEITOS = ['mais', 'menos', 'explode', 'rerola', 'extra', 'dobra', 'nota'];
  const SO_POR_DADO = ['explode', 'rerola'];
  const CONTA_VEZES = ['mais', 'menos', 'extra', 'nota'];
  const LIMITE_EXPLOSAO = 20;
  const LIMITE_EXTRA = 100;
  const CORES = ['#9A2F24', '#D4A440', '#3F5E55', '#2F5D8A', '#6B3F87', '#1F221F'];
  const ESTADOS = ['Caído', 'Preso', 'Às cegas', 'Ferida Aberta'];

  const int = (v, min, max, pad) => {
    let n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v);
    n = Math.round(n);
    if (!Number.isFinite(n)) n = pad;
    return Math.min(max, Math.max(min, n));
  };
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  let seq = 0;
  const novoId = () => 'i' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
  const arr = (a, n) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object').slice(0, n) : []);

  function limpaGrupos(g, n) {
    return arr(g, n || 10).map((x) => ({ qtd: int(x.qtd, 1, 30, 1), faces: FACES.includes(Number(x.faces)) ? Number(x.faces) : 6 }));
  }

  function limpaRegra(r, uid) {
    const gatilho = GATILHOS_DADO.includes(r.gatilho) || GATILHOS_ROLAGEM.includes(r.gatilho) ? r.gatilho : 'maximo';
    let efeito = EFEITOS.includes(r.efeito) ? r.efeito : 'mais';
    if (GATILHOS_ROLAGEM.includes(gatilho) && SO_POR_DADO.includes(efeito)) efeito = 'mais';
    return {
      id: uid(r.id),
      alvo: typeof r.alvo === 'string' && r.alvo ? r.alvo.slice(0, 60) : 'todos',
      gatilho,
      efeito,
      valor: int(r.valor, 1, 200, 6),
      n: int(r.n, 1, 99, 1),
      extraQtd: int(r.extraQtd, 1, 10, 1),
      extraFaces: FACES.includes(Number(r.extraFaces)) ? Number(r.extraFaces) : 4,
      cadeia: r.cadeia === true,
      vezes: r.vezes === 'uma' ? 'uma' : 'cada',
      texto: str(r.texto, 200),
    };
  }

  function limpaFicha(f) {
    f = f && typeof f === 'object' ? f : {};
    const usados = new Set();
    const uid = (v) => {
      let id = typeof v === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(v) ? v : novoId();
      while (usados.has(id)) id = novoId();
      usados.add(id);
      return id;
    };
    const barras = arr(f.barras, 12).map((b) => {
      const max = int(b.max, 0, 9999, 10);
      return { id: uid(b.id), nome: str(b.nome, 40), cor: /^#[0-9a-fA-F]{6}$/.test(b.cor) ? b.cor : CORES[0], max, atual: int(b.atual, 0, 9999, max), couraca: b.couraca === true };
    });
    const atributos = arr(f.atributos, 30).map((a) => ({ id: uid(a.id), nome: str(a.nome, 40), valor: str(a.valor, 120) }));
    const ataques = arr(f.ataques, 30).map((a) => ({
      id: uid(a.id), nome: str(a.nome, 60), desc: str(a.desc, 600), dados: limpaGrupos(a.dados),
      bonus: int(a.bonus, -99, 99, 0), testeQtd: int(a.testeQtd, 0, 20, 0), testeAlvo: int(a.testeAlvo, 2, 10, 6),
    }));
    const testes = arr(f.testes, 30).map((t) => ({ id: uid(t.id), nome: str(t.nome, 60), qtd: int(t.qtd, 1, 20, 3), alvo: int(t.alvo, 2, 10, 6) }));
    const mecanicas = arr(f.mecanicas, 30).map((m) => ({
      id: uid(m.id), nome: str(m.nome, 60), desc: str(m.desc, 1000),
      tipo: ['texto', 'rolagem', 'acao'].includes(m.tipo) ? m.tipo : 'texto',
      regras: arr(m.regras, 10).map((r) => limpaRegra(r, uid)),
      acaoDados: limpaGrupos(m.acaoDados), acaoBonus: int(m.acaoBonus, -99, 99, 0),
      acaoModo: ['mostrar', 'cura', 'dano'].includes(m.acaoModo) ? m.acaoModo : 'mostrar',
      acaoBarra: typeof m.acaoBarra === 'string' ? m.acaoBarra.slice(0, 60) : '',
    }));
    const extras = [];
    for (const e of Array.isArray(f.estadosExtra) ? f.estadosExtra : []) {
      const t = str(e, 30).trim();
      if (t && !ESTADOS.includes(t) && !extras.includes(t) && extras.length < 12) extras.push(t);
    }
    const todos = [...ESTADOS, ...extras];
    const estados = [];
    for (const e of Array.isArray(f.estados) ? f.estados : []) if (todos.includes(e) && !estados.includes(e)) estados.push(e);
    return { barras, couraca: int(f.couraca, 0, 99, 0), atributos, ataques, testes, mecanicas, estados, estadosExtra: extras, tatica: str(f.tatica, 2000) };
  }

  // ---------- rolagens ----------
  function bate(r, d) {
    switch (r.gatilho) {
      case 'maximo': return d.valor === d.faces;
      case 'minimo': return d.valor === 1;
      case 'igual': return d.valor === r.valor;
      case 'acima': return d.valor >= r.valor;
      case 'abaixo': return d.valor <= r.valor;
    }
    return false;
  }
  const porDado = (r) => GATILHOS_DADO.includes(r.gatilho);

  function motivo(r, quais) {
    switch (r.gatilho) {
      case 'maximo': return quais.length > 1 ? quais.length + ' dados tiraram o máximo' : 'um dado tirou o máximo';
      case 'minimo': return quais.length > 1 ? quais.length + ' dados tiraram 1' : 'um dado tirou 1';
      case 'igual': return quais.length > 1 ? quais.length + ' dados tiraram ' + r.valor : 'um dado tirou ' + r.valor;
      case 'acima': return quais.length > 1 ? quais.length + ' dados tiraram ' + r.valor + ' ou mais' : 'um dado tirou ' + r.valor + ' ou mais';
      case 'abaixo': return quais.length > 1 ? quais.length + ' dados tiraram ' + r.valor + ' ou menos' : 'um dado tirou ' + r.valor + ' ou menos';
      case 'soma': return 'a soma dos dados chegou a ' + r.valor;
      case 'iguais': return 'dois dados tiraram o mesmo número';
      default: return 'sempre';
    }
  }

  function rolarAtaque(ficha, ataqueId, rnd) {
    const at = ficha.ataques.find((a) => a.id === ataqueId);
    if (!at) return null;
    const regras = [];
    for (const m of ficha.mecanicas) {
      if (m.tipo !== 'rolagem') continue;
      for (const r of m.regras) if (r.alvo === 'todos' || r.alvo === at.id) regras.push({ r, nome: m.nome || 'Mecânica' });
    }
    const dados = [];
    for (const g of at.dados) for (let i = 0; i < g.qtd; i++) dados.push({ faces: g.faces, valor: rnd(g.faces), origem: 'base' });

    // 1) rerolar: cada dado de base no máximo uma vez, na ordem das mecânicas
    for (const { r, nome } of regras) {
      if (r.efeito !== 'rerola' || !porDado(r)) continue;
      for (const d of dados) {
        if (d.origem !== 'base' || d.antes != null) continue;
        if (bate(r, d)) { d.antes = d.valor; d.valor = rnd(d.faces); d.regra = nome; }
      }
    }
    // 2) explodir: só a partir dos dados de base; em cadeia só se a regra pedir; teto de 20 dados novos
    let explodidos = 0, limite = false;
    for (const { r, nome } of regras) {
      if (r.efeito !== 'explode' || !porDado(r)) continue;
      const base = dados.filter((d) => d.origem === 'base');
      for (const d of base) {
        let atual = d;
        while (bate(r, atual)) {
          if (explodidos >= LIMITE_EXPLOSAO) { limite = true; break; }
          const novo = { faces: d.faces, valor: rnd(d.faces), origem: 'explosao', regra: nome };
          dados.push(novo);
          explodidos++;
          if (!r.cadeia) break;
          atual = novo;
        }
      }
    }
    // 3) os outros efeitos olham os dados do ataque (base + explosões), nunca os dados extras
    const doAtaque = dados.filter((d) => d.origem !== 'extra');
    const somaAtaque = doAtaque.reduce((s, d) => s + d.valor, 0);
    const valores = doAtaque.map((d) => d.valor);
    const temIguais = valores.some((v, i) => valores.indexOf(v) !== i);
    const ajustes = [], notas = [];
    let mult = 1, extras = 0, limiteExtra = false;
    for (const { r, nome } of regras) {
      if (r.efeito === 'rerola' || r.efeito === 'explode') continue;
      let vezes = 0, quais = [];
      if (porDado(r)) {
        quais = doAtaque.filter((d) => bate(r, d));
        vezes = quais.length;
        if (vezes && (r.vezes === 'uma' || !CONTA_VEZES.includes(r.efeito))) vezes = 1;
      } else if (r.gatilho === 'sempre') vezes = 1;
      else if (r.gatilho === 'soma') vezes = somaAtaque >= r.valor ? 1 : 0;
      else if (r.gatilho === 'iguais') vezes = temIguais ? 1 : 0;
      if (!vezes) continue;
      for (const d of quais) d.marcado = true;
      const porque = motivo(r, quais);
      if (r.efeito === 'mais') ajustes.push({ nome, valor: r.n * vezes, motivo: porque });
      else if (r.efeito === 'menos') ajustes.push({ nome, valor: -r.n * vezes, motivo: porque });
      else if (r.efeito === 'dobra') { mult *= 2; notas.push({ nome, texto: 'o dano dobra', motivo: porque }); }
      else if (r.efeito === 'nota') notas.push({ nome, texto: (r.texto || '(sem texto)') + (vezes > 1 ? ' (×' + vezes + ')' : ''), motivo: porque });
      else if (r.efeito === 'extra') {
        let n = 0;
        for (let k = 0; k < vezes * r.extraQtd; k++) {
          if (extras >= LIMITE_EXTRA) { limiteExtra = true; break; }
          dados.push({ faces: r.extraFaces, valor: rnd(r.extraFaces), origem: 'extra', regra: nome });
          extras++; n++;
        }
        notas.push({ nome, texto: 'rolou mais ' + n + 'd' + r.extraFaces, motivo: porque });
      }
    }
    const soma = dados.reduce((s, d) => s + d.valor, 0);
    const ajuste = ajustes.reduce((s, a) => s + a.valor, 0);
    const bruto = soma + at.bonus + ajuste;
    const total = Math.max(0, bruto * mult);
    return { tipo: 'ataque', titulo: at.nome || 'Ataque', dados, bonus: at.bonus, ajustes, notas, mult, soma, total, limite, limiteExtra };
  }

  function rotuloSucessos(n) {
    if (n <= 0) return 'Falha';
    if (n === 1) return 'Parcial';
    if (n <= 3) return 'Completo';
    return 'Extremo';
  }

  function rolarTeste(titulo, qtd, alvo, rnd) {
    qtd = int(qtd, 1, 20, 1); alvo = int(alvo, 2, 10, 6);
    const dados = [];
    for (let i = 0; i < qtd; i++) { const v = rnd(10); dados.push({ faces: 10, valor: v, origem: 'base', sucesso: v >= alvo }); }
    const sucessos = dados.filter((d) => d.sucesso).length;
    return { tipo: 'teste', titulo: titulo || 'Teste', dados, alvo, sucessos, rotulo: rotuloSucessos(sucessos) };
  }

  function rolarAcao(m, rnd) {
    const dados = [];
    for (const g of m.acaoDados) for (let i = 0; i < g.qtd; i++) dados.push({ faces: g.faces, valor: rnd(g.faces), origem: 'base' });
    const soma = dados.reduce((s, d) => s + d.valor, 0);
    return { tipo: 'acao', titulo: m.nome || 'Ação', dados, bonus: m.acaoBonus, soma, total: Math.max(0, soma + m.acaoBonus) };
  }

  function lerExpressao(txt) {
    const s = String(txt == null ? '' : txt).toLowerCase().replace(/\s+/g, '');
    if (!s || s.length > 60) return null;
    if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(s)) return null;
    const partes = s.match(/[+-]?(\d*d\d+|\d+)/g);
    const grupos = [];
    let bonus = 0, totalDados = 0;
    for (const p of partes) {
      const sinal = p[0] === '-' ? -1 : 1;
      const corpo = p.replace(/^[+-]/, '');
      if (corpo.includes('d')) {
        const [q, f] = corpo.split('d');
        const qtd = q === '' ? 1 : Number(q), faces = Number(f);
        if (!(qtd >= 1 && qtd <= 50) || !(faces >= 2 && faces <= 1000)) return null;
        totalDados += qtd;
        if (totalDados > 100) return null;
        grupos.push({ qtd, faces, sinal });
      } else {
        bonus += sinal * Number(corpo);
      }
    }
    if (!grupos.length || Math.abs(bonus) > 9999) return null;
    return { grupos, bonus, texto: s };
  }

  function rolarLivre(txt, rnd) {
    const e = lerExpressao(txt);
    if (!e) return null;
    const dados = [];
    for (const g of e.grupos) for (let i = 0; i < g.qtd; i++) dados.push({ faces: g.faces, valor: rnd(g.faces), origem: 'base', sinal: g.sinal });
    const soma = dados.reduce((s, d) => s + d.sinal * d.valor, 0);
    return { tipo: 'livre', titulo: e.texto, dados, bonus: e.bonus, soma, total: soma + e.bonus };
  }

  function nomeAtaque(ficha, id) {
    const a = ficha.ataques.find((x) => x.id === id);
    return a ? (a.nome || 'ataque sem nome') : null;
  }
  function regraOrfa(r, ficha) { return r.alvo !== 'todos' && nomeAtaque(ficha, r.alvo) == null; }

  function frase(r, ficha) {
    const nome = r.alvo === 'todos' ? null : nomeAtaque(ficha, r.alvo);
    const onde = r.alvo === 'todos' ? 'Em qualquer ataque' : (nome != null ? 'Em “' + nome + '”' : 'Num ataque que não existe mais');
    const quando = {
      maximo: 'quando um dado tirar o valor máximo', minimo: 'quando um dado tirar 1',
      igual: 'quando um dado tirar ' + r.valor, acima: 'quando um dado tirar ' + r.valor + ' ou mais',
      abaixo: 'quando um dado tirar ' + r.valor + ' ou menos', soma: 'quando a soma dos dados for ' + r.valor + ' ou mais',
      sempre: 'sempre', iguais: 'quando dois dados tirarem o mesmo número',
    }[r.gatilho];
    const vz = porDado(r) && CONTA_VEZES.includes(r.efeito) ? (r.vezes === 'uma' ? ', uma vez por rolagem' : ', por dado') : '';
    const efeito = {
      mais: '+' + r.n + ' de dano' + vz, menos: '−' + r.n + ' de dano' + vz,
      explode: 'rola mais um dado igual' + (r.cadeia ? ', e de novo enquanto continuar' : ''),
      rerola: 'rola esse dado de novo e fica com o novo', extra: 'rola mais ' + r.extraQtd + 'd' + r.extraFaces + vz,
      dobra: 'o dano dobra', nota: 'anota “' + (r.texto || '…') + '”' + vz,
    }[r.efeito];
    return onde + ', ' + quando + ': ' + efeito + '.';
  }

  function textoDados(grupos, bonus) {
    let t = grupos.map((g) => g.qtd + 'd' + g.faces).join(' + ');
    if (bonus) t = t ? t + (bonus > 0 ? ' + ' : ' − ') + Math.abs(bonus) : String(bonus);
    return t || '0';
  }

  return { FACES, CORES, ESTADOS, GATILHOS_DADO, GATILHOS_ROLAGEM, SO_POR_DADO, CONTA_VEZES, LIMITE_EXPLOSAO, LIMITE_EXTRA, novoId, limpaFicha,
    rolarAtaque, rolarTeste, rolarAcao, rolarLivre, lerExpressao, rotuloSucessos, frase, regraOrfa, nomeAtaque, textoDados };
})();
/*MOTOR-FIM*/

window.Motor = Motor;
