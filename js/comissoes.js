// Módulo Comissões — funcionário lança os próprios serviços; administrador vê todos
import {
  $, $$, ctx, voltar, brl, pct, esc, hoje, diaCurto, dataDe, inicial, parseValor, formatarValorInput, toast, traduzErro,
  intervaloMes, barraMes, lerPref, salvarPref, mostrarSalvo, icone,
} from './base.js?v=7';

const CORES = ['azul', 'vermelho', 'verde', 'roxo', 'amarelo', 'cinza']; // cores das etiquetas por tipo

const st = {
  func: lerPref('com.func', ''), // funcionário selecionado (admin) — '' = primeiro; 'todos'
  filtroTipo: null,
  tipos: [],
  funcs: [],
  itens: [],
};

const tipoPorId = (id) => st.tipos.find((t) => t.id === id);
const nomeTipo = (id) => tipoPorId(id)?.nome ?? '—';
const corTipo = (id) => CORES[Math.max(0, st.tipos.findIndex((t) => t.id === id)) % CORES.length];
const nomeFunc = (id) => st.funcs.find((f) => f.user_id === id)?.nome ?? (id === ctx.perfil?.user_id ? ctx.perfil.nome : '—');
const funcSelecionado = () => {
  if (!ctx.admin) return ctx.perfil.user_id;
  if (st.func === 'todos') return null;
  if (st.funcs.some((f) => f.user_id === st.func)) return st.func;
  return st.funcs[0]?.user_id ?? null;
};

async function carregar() {
  const [de, ate] = intervaloMes();
  try {
    const [tipos, funcs] = await Promise.all([ctx.api.tipos(), ctx.admin ? ctx.api.funcionarios() : []]);
    st.tipos = tipos.map((t) => ({ ...t, percentual: Number(t.percentual) }));
    st.funcs = funcs;
    const f = funcSelecionado();
    const itens = (ctx.admin && !f && st.func !== 'todos') ? [] : await ctx.api.comissoes(de, ate, f);
    st.itens = itens.map((c) => ({ ...c, valor: Number(c.valor), percentual: Number(c.percentual), valor_comissao: Number(c.valor_comissao) }));
  } catch (e) { toast(traduzErro(e)); }
}

// ---------------- Telas ----------------
function render() {
  const el = $('#conteudo');
  const admin = ctx.admin;
  const f = funcSelecionado();
  const seletor = admin && st.funcs.length ? `
    <div class="seg seg-func">
      ${st.funcs.map((x) => `<button data-func="${esc(x.user_id)}" class="${x.user_id === f ? 'ativo' : ''}">${esc(x.nome)}</button>`).join('')}
      ${st.funcs.length > 1 ? `<button data-func="todos" class="${st.func === 'todos' ? 'ativo' : ''}">Todos</button>` : ''}
    </div>` : '';
  el.innerHTML = `
    <div class="cab">
      <h1 class="cab-tit">Comissões</h1>
      ${seletor}
      ${barraMes()}
      <button class="btn btn-primario btn-cab so-pc" data-acao="novo">${icone('mais_sinal')}Novo serviço</button>
    </div>
    <div class="corpo">${telaLancamentos()}</div>`;
}

function telaLancamentos() {
  const admin = ctx.admin;
  if (admin && !st.funcs.length) {
    return `<div class="cartao vazio mt">Nenhum funcionário cadastrado ainda.<br>Crie o usuário dele em <button class="link" data-ir="usuarios">Usuários</button> com o perfil <b>Funcionário</b>.</div>`;
  }
  const todos = admin && st.func === 'todos';
  const lista = st.filtroTipo ? st.itens.filter((c) => c.tipo_id === st.filtroTipo) : st.itens;
  const total = st.itens.reduce((s, c) => s + c.valor_comissao, 0);
  const porTipo = new Map();
  st.itens.forEach((c) => {
    const r = porTipo.get(c.tipo_id) || { qtd: 0, valor: 0, com: 0 };
    r.qtd++; r.valor += c.valor; r.com += c.valor_comissao; porTipo.set(c.tipo_id, r);
  });
  const tiposCards = st.tipos.filter((t) => t.ativo || porTipo.has(t.id));
  const rotuloTotal = admin ? (todos ? 'Comissão a pagar · todos' : `Comissão a pagar · ${esc(nomeFunc(funcSelecionado()))}`) : 'Sua comissão no mês';

  let html = `
    <div class="kpis kpis-com">
      <div class="cartao kpi destaque-cheio"><div class="k-rotulo">${rotuloTotal}</div><div class="k-valor">${brl.format(total)}</div>
        <small>${st.itens.length} ${st.itens.length === 1 ? 'serviço' : 'serviços'} no mês</small></div>
      ${tiposCards.map((t) => { const r = porTipo.get(t.id) || { qtd: 0, valor: 0, com: 0 }; return `
        <button class="cartao kpi kpi-tipo ${st.filtroTipo === t.id ? 'sel' : ''}" data-ftipo="${esc(t.id)}">
          <div class="k-rotulo"><i class="ponto ${corTipo(t.id)}"></i>${esc(t.nome)} · ${pct(t.percentual)}</div>
          <div class="k-valor">${brl.format(r.com)}</div>
          <small>${r.qtd} ${r.qtd === 1 ? 'serviço' : 'serviços'} · ${brl.format(r.valor)}</small>
        </button>`; }).join('')}
    </div>
    <div class="titulo-sec"><h3>Lançamentos${st.filtroTipo ? ` · ${esc(nomeTipo(st.filtroTipo))}` : ''}</h3>
      ${st.filtroTipo ? '<button class="link" data-acao="limpar-tipo">Ver todos</button>' : ''}</div>`;

  if (!lista.length) {
    return html + `<div class="cartao vazio">Nenhum serviço lançado neste mês.${ctx.ehPc ? '' : '<br>Toque no <strong>+</strong> para lançar.'}</div>`;
  }
  if (ctx.ehPc) {
    return html + `<div class="cartao tabela-card"><table class="tabela">
      <thead><tr><th>Data</th>${todos ? '<th>Funcionário</th>' : ''}<th>Serviço</th><th>Descrição</th><th class="r">Valor</th><th class="r">%</th><th class="r">Comissão</th></tr></thead>
      <tbody>${lista.map((c) => `<tr data-com="${esc(c.id)}">
        <td>${diaCurto(c.data)}</td>${todos ? `<td>${esc(nomeFunc(c.funcionario_id))}</td>` : ''}
        <td><span class="etiqueta ${corTipo(c.tipo_id)}">${esc(nomeTipo(c.tipo_id))}</span></td>
        <td class="desc">${esc(c.descricao || '')}</td>
        <td class="r">${brl.format(c.valor)}</td><td class="r suave">${pct(c.percentual)}</td>
        <td class="r forte">${brl.format(c.valor_comissao)}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }
  return html + `<div class="lista">${lista.map((c) => {
    const sub = [dataDe(c.data).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }), todos ? nomeFunc(c.funcionario_id) : null, c.descricao].filter(Boolean).join(' · ');
    return `<button class="item" data-com="${esc(c.id)}">
      <span class="bolinha ${corTipo(c.tipo_id)}">${inicial(nomeTipo(c.tipo_id))}</span>
      <span class="item-meio"><b>${esc(nomeTipo(c.tipo_id))}</b><small>${esc(sub)}</small></span>
      <span class="item-valor"><span>${brl.format(c.valor)}</span><small class="pos">+ ${brl.format(c.valor_comissao)}</small></span>
    </button>`; }).join('')}</div>`;
}

// Página Cadastros › Tipos de serviço
let pagina = 'comissoes';
function renderTipos() {
  $('#conteudo').innerHTML = `
    ${voltar('cadastros', 'Cadastros')}
    <div class="cab">
      <h1 class="cab-tit mostrar">Tipos de serviço</h1>
      <button class="btn btn-primario btn-cab so-pc" data-acao="novo-tipo">${icone('mais_sinal')}Novo tipo</button>
    </div>
    <div class="corpo">${telaTipos()}</div>`;
}
const redesenhar = () => (pagina === 'tipos' ? renderTipos() : render());

function telaTipos() {
  const grupo = (titulo, itens) => itens.length ? `
    <div class="cat-grupo"><h3>${titulo}</h3><div class="lista">${itens.map((t) => `
      <button class="item" data-tipo-edit="${esc(t.id)}">
        <span class="bolinha ${corTipo(t.id)}">${inicial(t.nome)}</span>
        <span class="item-meio"><b>${esc(t.nome)}</b><small>Comissão de ${pct(t.percentual)}</small></span>
        <span class="acao">${t.ativo ? 'Editar' : 'Restaurar'}</span>
      </button>`).join('')}</div></div>` : '';
  return `<div class="estreito">
    ${grupo('Ativos', st.tipos.filter((t) => t.ativo))}
    ${grupo('Arquivados', st.tipos.filter((t) => !t.ativo))}
    <p class="nota">Alterar o percentual vale para os próximos lançamentos. Os já lançados mantêm o percentual da época.</p>
  </div>`;
}

// ---------------- Formulário de serviço ----------------
const form = { id: null, tipo: null, salvando: false };
const ultimaData = { data: null, registradaEm: null };

function abrirServico(c = null) {
  form.id = c?.id ?? null;
  form.tipo = c?.tipo_id ?? null;
  $('#com-titulo').textContent = c ? 'Editar serviço' : 'Novo serviço';
  const campoFunc = $('#com-func-campo');
  campoFunc.hidden = !ctx.admin;
  if (ctx.admin) {
    $('#com-func').innerHTML = st.funcs.filter((f) => f.ativo || f.user_id === c?.funcionario_id)
      .map((f) => `<option value="${esc(f.user_id)}">${esc(f.nome)}</option>`).join('');
    $('#com-func').value = c?.funcionario_id ?? funcSelecionado() ?? st.funcs[0]?.user_id ?? '';
  }
  $('#com-valor').value = c ? formatarValorInput(c.valor) : '';
  $('#com-data').value = c?.data ?? (ultimaData.data && ultimaData.registradaEm === hoje() ? ultimaData.data : hoje());
  $('#com-desc').value = c?.descricao ?? '';
  $('#com-excluir').hidden = !c;
  $('#com-erro').textContent = '';
  $('#com-ultimo').hidden = true;
  $('#com-pct-atual').textContent = c ? `Percentual gravado neste lançamento: ${pct(c.percentual)}` : '';
  renderForm();
  $('#dlg-com').showModal();
  if (!c) setTimeout(() => $('#com-valor').focus(), 50);
}

function percentualDoForm() {
  const c = form.id && st.itens.find((x) => x.id === form.id);
  if (c && c.tipo_id === form.tipo) return c.percentual;   // edição mantém o percentual gravado
  return tipoPorId(form.tipo)?.percentual ?? null;
}

function renderForm() {
  const atual = form.id && st.itens.find((x) => x.id === form.id);
  const tipos = st.tipos.filter((t) => t.ativo || t.id === atual?.tipo_id);
  $('#com-tipos').innerHTML = tipos.length
    ? tipos.map((t) => `<button type="button" data-id="${esc(t.id)}" class="${t.id === form.tipo ? 'ativo' : ''}">${esc(t.nome)} <small>${pct(t.percentual)}</small></button>`).join('')
    : '<div class="vazio">Nenhum tipo de serviço cadastrado.</div>';
  atualizarPrevia();
}

function atualizarPrevia() {
  const v = parseValor($('#com-valor').value);
  const p = percentualDoForm();
  $('#com-previa').textContent = v > 0 && p != null ? `Comissão: ${brl.format(Math.round(v * p) / 100)} (${pct(p)})` : '';
}

async function salvarServico(ev) {
  ev.preventDefault();
  if (form.salvando) return;
  const valor = parseValor($('#com-valor').value);
  const erro = $('#com-erro');
  if (!form.tipo) return (erro.textContent = 'Escolha o tipo de serviço.');
  if (!(valor > 0)) return (erro.textContent = 'Informe um valor maior que zero.');
  if (!$('#com-data').value) return (erro.textContent = 'Informe a data.');
  if (ctx.admin && !$('#com-func').value) return (erro.textContent = 'Escolha o funcionário.');
  const editando = !!form.id;
  const dados = {
    id: form.id ?? undefined,
    tipo_id: form.tipo,
    valor,
    data: $('#com-data').value,
    descricao: $('#com-desc').value.trim() || null,
    funcionario_id: ctx.admin ? $('#com-func').value : ctx.perfil.user_id,
  };
  const btn = $('#form-com [type=submit]');
  form.salvando = true; btn.disabled = true; erro.textContent = '';
  try {
    const r = await ctx.api.salvarComissao(dados);
    if (editando) {
      $('#dlg-com').close(); toast('Serviço atualizado');
    } else {
      ultimaData.data = dados.data; ultimaData.registradaEm = hoje();
      const com = r?.valor_comissao != null ? Number(r.valor_comissao) : Math.round(valor * (percentualDoForm() || 0)) / 100;
      mostrarSalvo($('#com-ultimo'), `✓ Salvo: ${nomeTipo(dados.tipo_id)} · ${brl.format(valor)} · comissão ${brl.format(com)} · ${diaCurto(dados.data)}`);
      $('#com-valor').value = ''; $('#com-desc').value = '';
      form.tipo = null; renderForm();
      $('#com-valor').focus();
    }
    await carregar(); render();
  } catch (e) { erro.textContent = traduzErro(e); } finally { form.salvando = false; btn.disabled = false; }
}

async function excluirServico() {
  if (!form.id || !confirm('Excluir este serviço?')) return;
  try {
    await ctx.api.excluirComissao(form.id);
    $('#dlg-com').close(); toast('Serviço excluído');
    await carregar(); render();
  } catch (e) { $('#com-erro').textContent = traduzErro(e); }
}

// ---------------- Tipos de serviço (admin) ----------------
let tipoEdit = null;
function abrirTipo(t = null) {
  tipoEdit = t;
  $('#tipo-titulo').textContent = t ? 'Editar tipo de serviço' : 'Novo tipo de serviço';
  $('#tipo-nome').value = t?.nome ?? '';
  $('#tipo-pct').value = t ? String(t.percentual).replace('.', ',') : '';
  $('#tipo-arquivar').hidden = !t;
  $('#tipo-arquivar').textContent = t && !t.ativo ? 'Restaurar tipo' : 'Arquivar tipo';
  $('#tipo-erro').textContent = '';
  $('#dlg-tipo').showModal();
}

async function salvarTipo(ev) {
  ev.preventDefault();
  const nome = $('#tipo-nome').value.trim().replace(/\s+/g, ' ');
  const p = parseValor($('#tipo-pct').value);
  const erro = $('#tipo-erro');
  if (!nome) return (erro.textContent = 'Informe o nome.');
  if (!(p >= 0 && p <= 100)) return (erro.textContent = 'O percentual deve ser entre 0 e 100.');
  try {
    await ctx.api.salvarTipo({ id: tipoEdit?.id, nome, percentual: p });
    $('#dlg-tipo').close(); toast('Tipo salvo');
    await carregar(); redesenhar();
  } catch (e) { erro.textContent = traduzErro(e); }
}

async function arquivarTipo() {
  if (!tipoEdit) return;
  const arquivar = tipoEdit.ativo;
  if (arquivar && !confirm(`Arquivar "${tipoEdit.nome}"? Ele some das opções de lançamento, mas o histórico continua.`)) return;
  try {
    await ctx.api.salvarTipo({ id: tipoEdit.id, ativo: !arquivar });
    $('#dlg-tipo').close(); toast(arquivar ? 'Tipo arquivado' : 'Tipo restaurado');
    await carregar(); redesenhar();
  } catch (e) { $('#tipo-erro').textContent = traduzErro(e); }
}

// ---------------- Interface do módulo ----------------
export const comissoes = {
  id: 'comissoes',
  titulo: 'Comissões',
  async abrir() { pagina = 'comissoes'; render(); await carregar(); render(); },
  async recarregar() { await carregar(); render(); },
  render,
  novo() { abrirServico(); },
  async clique(e) {
    const t = e.target;
    const f = t.closest('[data-func]');
    if (f) { st.func = f.dataset.func; salvarPref('com.func', st.func); st.filtroTipo = null; render(); await carregar(); render(); return; }
    const ft = t.closest('[data-ftipo]');
    if (ft) { st.filtroTipo = st.filtroTipo === ft.dataset.ftipo ? null : ft.dataset.ftipo; render(); return; }
    const c = t.closest('[data-com]');
    if (c) return abrirServico(st.itens.find((x) => x.id === c.dataset.com));
    const te = t.closest('[data-tipo-edit]');
    if (te) return abrirTipo(tipoPorId(te.dataset.tipoEdit));
    const acao = t.closest('[data-acao]')?.dataset.acao;
    if (acao === 'limpar-tipo') { st.filtroTipo = null; render(); }
    if (acao === 'novo') comissoes.novo();
    if (acao === 'novo-tipo') abrirTipo();
  },
  ligar() {
    $('#com-tipos').addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      form.tipo = b.dataset.id; renderForm();
    });
    $('#com-valor').addEventListener('input', atualizarPrevia);
    $('#com-valor').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !form.tipo) { e.preventDefault(); e.target.blur(); }
    });
    $('#form-com').addEventListener('submit', salvarServico);
    $('#com-excluir').addEventListener('click', excluirServico);
    $('#form-tipo').addEventListener('submit', salvarTipo);
    $('#tipo-arquivar').addEventListener('click', arquivarTipo);
  },
  sair() { st.itens = []; st.funcs = []; st.tipos = []; st.filtroTipo = null; },
};

// ---------------- Cadastros › Tipos de serviço ----------------
export const tiposServico = {
  id: 'tipos',
  titulo: 'Tipos de serviço',
  async abrir() { pagina = 'tipos'; renderTipos(); await carregar(); renderTipos(); },
  async recarregar() { await carregar(); renderTipos(); },
  render: renderTipos,
  novo() { abrirTipo(); },
  clique(e) {
    const te = e.target.closest('[data-tipo-edit]');
    if (te) return abrirTipo(tipoPorId(te.dataset.tipoEdit));
    if (e.target.closest('[data-acao="novo-tipo"]')) abrirTipo();
  },
};
