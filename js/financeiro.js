// Módulo Financeiro (Pessoal / Escritório) — só administrador
import {
  $, $$, ctx, voltar, brl, esc, hoje, dataDe, diaCurto, inicial, parseValor, formatarValorInput, toast, traduzErro,
  intervaloMes, barraMes, lerPref, salvarPref, mostrarSalvo, marcarSeg, icone,
} from './base.js?v=7';

const CATEGORIAS_PADRAO = [
  ['Combustível', 'saida'], ['Lanches', 'saida'], ['Bar', 'saida'],
  ['Contas', 'saida'], ['Veículo', 'saida'], ['Salário', 'entrada'],
];
const ESPACOS_PADRAO = { pessoal: 'Pessoal', escritorio: 'Escritório TI' };
export let ESPACOS = { ...ESPACOS_PADRAO };

const st = {
  espaco: lerPref('espaco', 'pessoal'),
  aba: 'resumo',              // resumo | lancamentos
  visaoCat: null,           // null = só últimos lançamentos; 'entrada' | 'saida' = mostra por categoria
  filtroCat: null,
  cats: [],
  lancs: [],
  semeado: false,
};

export function definirNomes(espacos) {
  ESPACOS = { ...ESPACOS_PADRAO };
  if (espacos?.pessoal) ESPACOS.pessoal = String(espacos.pessoal).slice(0, 18);
  if (espacos?.escritorio) ESPACOS.escritorio = String(espacos.escritorio).slice(0, 18);
}

const catPorId = (id) => st.cats.find((c) => c.id === id);
const nomeCat = (id) => catPorId(id)?.nome ?? '—';

// ---------------- Dados ----------------
async function carregar(comCategorias = true) {
  const [de, ate] = intervaloMes();
  try {
    if (!st.semeado) {
      st.semeado = true;
      if ((await ctx.api.contarCategorias()) === 0) {
        await ctx.api.criarCategorias(CATEGORIAS_PADRAO.map(([nome, tipo]) => ({ espaco: 'pessoal', nome, tipo })));
      }
    }
    const [cats, lancs] = await Promise.all([
      comCategorias ? ctx.api.categorias(st.espaco) : st.cats,
      ctx.api.lancamentos(st.espaco, de, ate),
    ]);
    st.cats = cats;
    st.lancs = lancs.map((l) => ({ ...l, valor: Number(l.valor) }));
  } catch (e) { toast(traduzErro(e)); }
}

function totais(lista) {
  let ent = 0, sai = 0;
  lista.forEach((l) => { if (l.tipo === 'entrada') ent += l.valor; else sai += l.valor; });
  return { ent, sai, saldo: ent - sai };
}

// ---------------- Telas ----------------
function render() {
  const el = $('#conteudo');
  el.innerHTML = `
    <div class="cab">
      <h1 class="cab-tit">Financeiro</h1>
      <div class="seg seg-espaco">
        ${Object.entries(ESPACOS).map(([k, v]) => `<button data-espaco="${k}" class="${k === st.espaco ? 'ativo' : ''}">${esc(v)}</button>`).join('')}
      </div>
      ${barraMes()}
      <button class="btn btn-primario btn-cab so-pc" data-acao="novo">${icone('mais_sinal')}Novo lançamento</button>
    </div>
    <div class="pills">
      ${[['resumo', 'Resumo'], ['lancamentos', 'Lançamentos']]
        .map(([k, v]) => `<button data-aba="${k}" class="${k === st.aba ? 'ativo' : ''}">${v}</button>`).join('')}
    </div>
    <div class="corpo">${st.aba === 'lancamentos' ? telaLancamentos() : telaResumo()}</div>`;
  $$('[data-w]', el).forEach((b) => { b.style.width = b.dataset.w + '%'; });
}

// Página Cadastros › Categorias
let pagina = 'financeiro';
function renderCategorias() {
  $('#conteudo').innerHTML = `
    ${voltar('cadastros', 'Cadastros')}
    <div class="cab">
      <h1 class="cab-tit mostrar">Categorias</h1>
      <div class="seg seg-espaco">
        ${Object.entries(ESPACOS).map(([k, v]) => `<button data-espaco="${k}" class="${k === st.espaco ? 'ativo' : ''}">${esc(v)}</button>`).join('')}
      </div>
      <button class="btn btn-primario btn-cab so-pc" data-acao="nova-cat">${icone('mais_sinal')}Nova categoria</button>
    </div>
    <div class="corpo">${telaCategorias()}</div>`;
}
const redesenhar = () => (pagina === 'categorias' ? renderCategorias() : render());

function telaResumo() {
  const { ent, sai, saldo } = totais(st.lancs);
  const tipo = st.visaoCat;
  const qtd = ctx.ehPc ? 8 : 5;
  const cartaoTipo = (t, rotulo, valor, cls) => `
    <button class="cartao kpi kpi-tipo kpi-${t} ${tipo === t ? 'sel' : ''}" data-visao="${t}" aria-pressed="${tipo === t}">
      <div class="k-rotulo">${rotulo}<svg class="k-seta" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></div>
      <div class="k-valor ${cls}">${brl.format(valor)}</div>
    </button>`;

  let porCategoria = '';
  if (tipo) {
    const porCat = new Map();
    st.lancs.filter((l) => l.tipo === tipo).forEach((l) => porCat.set(l.categoria_id, (porCat.get(l.categoria_id) || 0) + l.valor));
    const linhas = [...porCat.entries()].sort((x, y) => y[1] - x[1]);
    const total = tipo === 'saida' ? sai : ent;
    const maior = linhas[0]?.[1] || 1;
    const barras = linhas.length
      ? `<div class="barras ${tipo}-cor">${linhas.map(([id, v]) => `
          <button class="barra" data-cat="${esc(id)}">
            <div class="barra-topo"><span>${esc(nomeCat(id))}<small>${Math.round((v / total) * 100)}%</small></span><span>${brl.format(v)}</span></div>
            <div class="trilho"><i data-w="${((v / maior) * 100).toFixed(1)}"></i></div>
          </button>`).join('')}</div>`
      : `<div class="vazio">Nenhuma ${tipo === 'saida' ? 'saída' : 'entrada'} neste mês.</div>`;
    porCategoria = `
      <section>
        <div class="titulo-sec"><h3>${tipo === 'saida' ? 'Saídas' : 'Entradas'} por categoria</h3></div>
        <div class="cartao">${barras}</div>
      </section>`;
  }

  const ultimos = `
      <section>
        <div class="titulo-sec"><h3>Últimos lançamentos</h3>${st.lancs.length ? '<button class="link" data-aba="lancamentos">Ver todos</button>' : ''}</div>
        ${st.lancs.length ? `<div class="lista">${st.lancs.slice(0, qtd).map(itemLanc).join('')}</div>`
          : '<div class="cartao vazio">Toque no <strong>+</strong> para lançar seu primeiro gasto ou entrada.</div>'}
      </section>`;

  return `
    <div class="kpis">
      <div class="cartao kpi destaque"><div class="k-rotulo">Saldo do mês</div><div class="k-valor ${saldo >= 0 ? 'pos' : 'neg'}">${brl.format(saldo)}</div></div>
      ${cartaoTipo('entrada', 'Entradas', ent, 'pos')}
      ${cartaoTipo('saida', 'Saídas', sai, 'neg')}
    </div>
    <div class="${tipo ? 'duas-col' : ''}">${porCategoria}${ultimos}</div>`;
}

function itemLanc(l) {
  const nome = nomeCat(l.categoria_id);
  const sub = [dataDe(l.data).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }), l.descricao].filter(Boolean).join(' · ');
  return `<button class="item" data-lanc="${esc(l.id)}">
    <span class="bolinha ${l.tipo}">${inicial(nome)}</span>
    <span class="item-meio"><b>${esc(nome)}</b><small>${esc(sub)}</small></span>
    <span class="item-valor ${l.tipo}">${l.tipo === 'saida' ? '−' : '+'} ${brl.format(l.valor)}</span>
  </button>`;
}

function telaLancamentos() {
  const lista = st.filtroCat ? st.lancs.filter((l) => l.categoria_id === st.filtroCat) : st.lancs;
  const { ent, sai } = totais(lista);
  let html = '<div class="linha-filtros">';
  if (st.filtroCat) html += `<div class="filtro">${esc(nomeCat(st.filtroCat))}<button data-acao="limpar-filtro" aria-label="Remover filtro"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  html += `<div class="totais-linha"><span class="pos">+ ${brl.format(ent)}</span><span class="neg">− ${brl.format(sai)}</span></div></div>`;
  if (!lista.length) return html + '<div class="cartao vazio mt">Nenhum lançamento neste mês.</div>';

  if (ctx.ehPc) {
    return html + `<div class="cartao tabela-card"><table class="tabela">
      <thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th class="r">Valor</th></tr></thead>
      <tbody>${lista.map((l) => `<tr data-lanc="${esc(l.id)}">
        <td>${diaCurto(l.data)}</td>
        <td><span class="chip-cat ${l.tipo}">${esc(nomeCat(l.categoria_id))}</span></td>
        <td class="desc">${esc(l.descricao || '')}</td>
        <td class="r forte ${l.tipo === 'saida' ? 'neg' : 'pos'}">${l.tipo === 'saida' ? '−' : '+'} ${brl.format(l.valor)}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }
  const grupos = new Map();
  lista.forEach((l) => { if (!grupos.has(l.data)) grupos.set(l.data, []); grupos.get(l.data).push(l); });
  grupos.forEach((itens, data) => {
    const rot = data === hoje() ? 'Hoje' : dataDe(data).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    html += `<div class="dia">${esc(rot)}</div><div class="lista">${itens.map(itemLanc).join('')}</div>`;
  });
  return html;
}

function telaCategorias() {
  const grupo = (titulo, itens, arquivadas = false) => itens.length ? `
    <div class="cat-grupo"><h3>${titulo}</h3><div class="lista">${itens.map((c) => `
      <button class="item" data-cat-edit="${esc(c.id)}">
        <span class="bolinha ${c.tipo}">${inicial(c.nome)}</span>
        <span class="item-meio"><b>${esc(c.nome)}</b>${arquivadas ? `<small>${c.tipo === 'saida' ? 'Saída' : 'Entrada'}</small>` : ''}</span>
        <span class="acao">${arquivadas ? 'Restaurar' : 'Editar'}</span>
      </button>`).join('')}</div></div>` : '';
  const ativas = st.cats.filter((c) => !c.arquivada);
  const html = grupo('Saídas', ativas.filter((c) => c.tipo === 'saida'))
    + grupo('Entradas', ativas.filter((c) => c.tipo === 'entrada'))
    + grupo('Arquivadas', st.cats.filter((c) => c.arquivada), true);
  return `<div class="estreito">${html || `<div class="cartao vazio mt">Nenhuma categoria em ${esc(ESPACOS[st.espaco])} ainda.</div>`}</div>`;
}

// ---------------- Lançamento ----------------
const formLanc = { id: null, tipo: 'saida', cat: null, salvando: false };
const ultimaData = { data: null, registradaEm: null };

function abrirLancamento(l = null) {
  formLanc.id = l?.id ?? null;
  formLanc.tipo = l?.tipo ?? 'saida';
  formLanc.cat = l?.categoria_id ?? null;
  $('#lanc-titulo').textContent = l ? 'Editar lançamento' : 'Novo lançamento';
  $('#lanc-espaco').textContent = ESPACOS[st.espaco];
  $('#lanc-valor').value = l ? formatarValorInput(l.valor) : '';
  $('#lanc-data').value = l?.data ?? (ultimaData.data && ultimaData.registradaEm === hoje() ? ultimaData.data : hoje());
  $('#lanc-desc').value = l?.descricao ?? '';
  $('#lanc-excluir').hidden = !l;
  $('#lanc-erro').textContent = '';
  $('#lanc-ultimo').hidden = true;
  renderFormLanc();
  $('#dlg-lanc').showModal();
  if (!l) setTimeout(() => $('#lanc-valor').focus(), 50);
}

function renderFormLanc() {
  marcarSeg('#lanc-tipo', 'tipo', formLanc.tipo);
  const cats = st.cats.filter((c) => c.tipo === formLanc.tipo && (!c.arquivada || c.id === formLanc.cat));
  if (formLanc.cat && !cats.some((c) => c.id === formLanc.cat)) formLanc.cat = null;
  $('#lanc-cats').innerHTML = cats.length
    ? cats.map((c) => `<button type="button" data-id="${esc(c.id)}" class="${c.id === formLanc.cat ? 'ativo' : ''}">${esc(c.nome)}</button>`).join('')
    : `<div class="vazio">Nenhuma categoria de ${formLanc.tipo === 'saida' ? 'saída' : 'entrada'}. Crie uma em Categorias.</div>`;
}

async function salvarLancamento(ev) {
  ev.preventDefault();
  if (formLanc.salvando) return;
  const valor = parseValor($('#lanc-valor').value);
  const erro = $('#lanc-erro');
  if (!(valor > 0)) return (erro.textContent = 'Informe um valor maior que zero.');
  if (!formLanc.cat) return (erro.textContent = 'Escolha uma categoria.');
  if (!$('#lanc-data').value) return (erro.textContent = 'Informe a data.');
  const btn = $('#form-lanc [type=submit]');
  const editando = !!formLanc.id;
  const dados = { id: formLanc.id ?? undefined, categoria_id: formLanc.cat, valor, data: $('#lanc-data').value, descricao: $('#lanc-desc').value.trim() || null };
  formLanc.salvando = true; btn.disabled = true; erro.textContent = '';
  try {
    await ctx.api.salvarLancamento(dados);
    if (editando) {
      $('#dlg-lanc').close();
      toast('Lançamento atualizado');
    } else {
      ultimaData.data = dados.data; ultimaData.registradaEm = hoje();
      mostrarSalvo($('#lanc-ultimo'), `✓ Salvo: ${nomeCat(dados.categoria_id)} · ${formLanc.tipo === 'saida' ? '−' : '+'} ${brl.format(valor)} · ${diaCurto(dados.data)}`);
      $('#lanc-valor').value = ''; $('#lanc-desc').value = '';
      formLanc.cat = null; renderFormLanc();
      $('#lanc-valor').focus();
    }
    await carregar(false); render();
  } catch (e) { erro.textContent = traduzErro(e); } finally { formLanc.salvando = false; btn.disabled = false; }
}

async function excluirLancamento() {
  if (!formLanc.id || !confirm('Excluir este lançamento?')) return;
  try {
    await ctx.api.excluirLancamento(formLanc.id);
    $('#dlg-lanc').close(); toast('Lançamento excluído');
    await carregar(false); render();
  } catch (e) { $('#lanc-erro').textContent = traduzErro(e); }
}

// ---------------- Categoria ----------------
const formCat = { id: null, tipo: 'saida' };

function abrirCategoria(c = null) {
  formCat.id = c?.id ?? null;
  formCat.tipo = c?.tipo ?? 'saida';
  $('#cat-titulo').textContent = c ? 'Editar categoria' : `Nova categoria · ${ESPACOS[st.espaco]}`;
  $('#cat-nome').value = c?.nome ?? '';
  $('#cat-tipo').hidden = !!c;
  $('#cat-arquivar').hidden = !c;
  $('#cat-arquivar').textContent = c?.arquivada ? 'Restaurar categoria' : 'Arquivar categoria';
  $('#cat-erro').textContent = '';
  marcarSeg('#cat-tipo', 'tipo', formCat.tipo);
  $('#dlg-cat').showModal();
}

async function salvarCategoria(ev) {
  ev.preventDefault();
  const nome = $('#cat-nome').value.trim().replace(/\s+/g, ' ');
  if (!nome) return ($('#cat-erro').textContent = 'Informe o nome.');
  try {
    if (formCat.id) await ctx.api.editarCategoria(formCat.id, { nome });
    else await ctx.api.criarCategorias([{ espaco: st.espaco, nome, tipo: formCat.tipo }]);
    $('#dlg-cat').close(); toast('Categoria salva');
    await carregar(true); redesenhar();
  } catch (e) { $('#cat-erro').textContent = traduzErro(e); }
}

async function alternarArquivo() {
  const c = catPorId(formCat.id);
  if (!c) return;
  if (!c.arquivada && !confirm(`Arquivar "${c.nome}"? Ela some das opções de lançamento, mas o histórico continua nos relatórios.`)) return;
  const arquivar = !c.arquivada;
  try {
    await ctx.api.editarCategoria(c.id, { arquivada: arquivar });
    $('#dlg-cat').close(); toast(arquivar ? 'Categoria arquivada' : 'Categoria restaurada');
    await carregar(true); redesenhar();
  } catch (e) { $('#cat-erro').textContent = traduzErro(e); }
}

// ---------------- Interface do módulo ----------------
export const financeiro = {
  id: 'financeiro',
  titulo: 'Financeiro',
  async abrir() { pagina = 'financeiro'; render(); await carregar(true); render(); },
  async recarregar() { await carregar(true); render(); },
  render,
  novo() { abrirLancamento(); },
  async clique(e) {
    const t = e.target;
    const esp = t.closest('[data-espaco]');
    if (esp) {
      if (esp.dataset.espaco === st.espaco) return;
      st.espaco = esp.dataset.espaco; st.filtroCat = null; salvarPref('espaco', st.espaco);
      render(); await carregar(true); render(); return;
    }
    const aba = t.closest('[data-aba]');
    if (aba) { st.aba = aba.dataset.aba; if (st.aba !== 'lancamentos') st.filtroCat = null; render(); scrollTo(0, 0); return; }
    const visao = t.closest('[data-visao]');
    if (visao) { st.visaoCat = st.visaoCat === visao.dataset.visao ? null : visao.dataset.visao; render(); return; }
    const barra = t.closest('[data-cat]');
    if (barra) { st.filtroCat = barra.dataset.cat; st.aba = 'lancamentos'; render(); scrollTo(0, 0); return; }
    const lanc = t.closest('[data-lanc]');
    if (lanc) return abrirLancamento(st.lancs.find((l) => l.id === lanc.dataset.lanc));
    const ce = t.closest('[data-cat-edit]');
    if (ce) return abrirCategoria(catPorId(ce.dataset.catEdit));
    const acao = t.closest('[data-acao]')?.dataset.acao;
    if (acao === 'limpar-filtro') { st.filtroCat = null; render(); }
    if (acao === 'nova-cat') abrirCategoria();
    if (acao === 'novo') financeiro.novo();
  },
  ligar() {
    $('#lanc-tipo').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tipo]'); if (!b) return;
      formLanc.tipo = b.dataset.tipo; formLanc.cat = null; renderFormLanc();
    });
    $('#lanc-cats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      formLanc.cat = b.dataset.id; renderFormLanc();
    });
    $('#form-lanc').addEventListener('submit', salvarLancamento);
    $('#lanc-excluir').addEventListener('click', excluirLancamento);
    $('#lanc-valor').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !formLanc.cat) { e.preventDefault(); e.target.blur(); }
    });
    $('#cat-tipo').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tipo]'); if (!b) return;
      formCat.tipo = b.dataset.tipo; marcarSeg('#cat-tipo', 'tipo', formCat.tipo);
    });
    $('#form-cat').addEventListener('submit', salvarCategoria);
    $('#cat-arquivar').addEventListener('click', alternarArquivo);
  },
  sair() { st.cats = []; st.lancs = []; st.semeado = false; },
};

// ---------------- Cadastros › Categorias ----------------
export const categorias = {
  id: 'categorias',
  titulo: 'Categorias',
  async abrir() { pagina = 'categorias'; renderCategorias(); await carregar(true); renderCategorias(); },
  async recarregar() { await carregar(true); renderCategorias(); },
  render: renderCategorias,
  novo() { abrirCategoria(); },
  async clique(e) {
    const t = e.target;
    const esp = t.closest('[data-espaco]');
    if (esp) {
      if (esp.dataset.espaco === st.espaco) return;
      st.espaco = esp.dataset.espaco; st.filtroCat = null; salvarPref('espaco', st.espaco);
      renderCategorias(); await carregar(true); renderCategorias(); return;
    }
    const ce = t.closest('[data-cat-edit]');
    if (ce) return abrirCategoria(catPorId(ce.dataset.catEdit));
    if (t.closest('[data-acao="nova-cat"]')) abrirCategoria();
  },
};
