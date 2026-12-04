// SIS-JVM · estrutura do app: login, menus e navegação entre módulos
import {
  $, $$, ctx, esc, inicial, toast, traduzErro, ligarDialogos, mudarMes, lerPref, salvarPref, icone, DEMO,
} from './js/base.js?v=6';
import { criarApi } from './js/api.js?v=6';
import { financeiro, definirNomes, ESPACOS } from './js/financeiro.js?v=6';
import { comissoes } from './js/comissoes.js?v=6';
import { usuarios } from './js/usuarios.js?v=6';

// ---------- Módulos e quem pode ver ----------
const MODULOS = {
  financeiro: { mod: financeiro, papeis: ['admin'], icone: 'financeiro', rotulo: 'Financeiro' },
  comissoes:  { mod: comissoes,  papeis: ['admin', 'funcionario'], icone: 'comissoes', rotulo: 'Comissões' },
  usuarios:   { mod: usuarios,   papeis: ['admin'], icone: 'usuarios', rotulo: 'Usuários', adm: true },
};
// Barra inferior do celular (até 4 módulos + "Mais"). Novos módulos entram aqui.
const BARRA = ['financeiro', 'comissoes'];

let rota = null;
const permitido = (r) => MODULOS[r]?.papeis.includes(ctx.perfil?.papel);
const atual = () => MODULOS[rota]?.mod;

// ---------- Início ----------
async function iniciar() {
  try {
    ctx.api = await criarApi();
  } catch (e) {
    mostrarLogin(e.message);
    $('#form-login button').disabled = true;
    return;
  }
  ligarDialogos();
  ligarEventos();
  Object.values(MODULOS).forEach((m) => m.mod.ligar?.());
  if (DEMO) $('#demo-aviso').hidden = false;
  const limite = new Promise((r) => setTimeout(() => r(null), 8000));
  const sessao = await Promise.race([ctx.api.sessao().catch(() => null), limite]);
  if (sessao) await entrarNoApp(); else mostrarLogin();
}

function mostrarLogin(msg = '') {
  $('#carregando').hidden = true;
  $('#tela-app').hidden = true;
  $('#tela-login').hidden = false;
  $('#login-erro').textContent = msg;
}

async function entrarNoApp() {
  let perfil = null;
  try { perfil = await ctx.api.meuPerfil(); } catch (e) { /* trata abaixo */ }
  if (!perfil || !perfil.ativo) {
    await ctx.api.sair();
    return mostrarLogin(perfil ? 'Este usuário está desativado. Fale com o administrador.'
      : 'Esta conta não tem acesso ao sistema. Fale com o administrador.');
  }
  ctx.perfil = perfil;
  try {
    ctx.usuario = await ctx.api.usuario();
    definirNomes(ctx.usuario?.user_metadata?.espacos);
  } catch { definirNomes(null); }

  $('#carregando').hidden = true;
  $('#tela-login').hidden = true;
  $('#tela-app').hidden = false;
  document.body.classList.toggle('so-funcionario', !ctx.admin);
  montarMenus();
  const salva = lerPref('rota', '');
  irPara(permitido(salva) ? salva : Object.keys(MODULOS).find(permitido));
}

// ---------- Menus ----------
function montarMenus() {
  const p = ctx.perfil;
  const item = (r, cls = 'gi') => `<button class="${cls}" data-rota="${r}">${icone(MODULOS[r].icone)}<span>${MODULOS[r].rotulo}</span></button>`;
  const normais = Object.keys(MODULOS).filter((r) => permitido(r) && !MODULOS[r].adm);
  const adm = Object.keys(MODULOS).filter((r) => permitido(r) && MODULOS[r].adm);
  $('#menu-lateral').innerHTML = normais.map((r) => item(r)).join('')
    + (adm.length ? `<div class="gsep">Administração</div>${adm.map((r) => item(r)).join('')}` : '');
  const chip = `<span class="avatar">${inicial(p.nome)}</span><span class="chip-txt"><b>${esc(p.nome)}</b><small>${esc(p.usuario)} · ${p.papel === 'admin' ? 'Administrador' : 'Funcionário'}</small></span>`;
  $('#chip-usuario').innerHTML = chip + icone('config');
  $('#btn-avatar').innerHTML = `<span class="avatar">${inicial(p.nome)}</span>`;

  const barra = BARRA.filter(permitido);
  const temMais = ctx.admin; // funcionário tem um módulo só: sem barra
  const semBarra = !temMais && barra.length < 2;   // um módulo só: não precisa de barra
  $('#menu-barra').innerHTML = semBarra ? '' : barra.map((r) => item(r, 'bi')).join('')
    + (temMais ? `<button class="bi" data-rota="mais">${icone('mais')}<span>Mais</span></button>` : '');
  $('#menu-barra').style.setProperty('--itens', barra.length + (temMais ? 1 : 0));
  document.body.classList.toggle('sem-barra', semBarra);
}

function marcarMenus() {
  $$('[data-rota]').forEach((b) => {
    const r = b.dataset.rota;
    const ativo = r === rota || (r === 'mais' && (rota === 'mais' || (MODULOS[rota] && !BARRA.includes(rota))));
    b.classList.toggle('ativo', ativo);
  });
}

async function irPara(r) {
  if (r === 'mais' && ctx.ehPc) r = 'financeiro';
  if (r !== 'mais' && !permitido(r)) r = Object.keys(MODULOS).find(permitido);
  rota = r;
  if (r !== 'mais') salvarPref('rota', r);
  marcarMenus();
  scrollTo(0, 0);
  const m = atual();
  $('#btn-novo').hidden = !m?.novo || r === 'usuarios';
  if (r === 'mais') return renderMais();
  await m.abrir();
}

function renderMais() {
  const adm = Object.keys(MODULOS).filter((r) => permitido(r) && !BARRA.includes(r));
  $('#conteudo').innerHTML = `
    <div class="cab"><h1 class="cab-tit mostrar">Mais</h1></div>
    <div class="corpo"><div class="estreito">
      <div class="lista">
        ${adm.map((r) => `<button class="item" data-rota="${r}"><span class="bolinha azul">${icone(MODULOS[r].icone)}</span>
          <span class="item-meio"><b>${MODULOS[r].rotulo}</b></span>${icone('seta')}</button>`).join('')}
        <button class="item" data-acao="config"><span class="bolinha cinza">${icone('config')}</span>
          <span class="item-meio"><b>Minha conta</b><small>Senha e nomes dos espaços</small></span>${icone('seta')}</button>
      </div>
      <button class="btn btn-perigo mt" data-acao="sair">Sair da conta</button>
    </div></div>`;
}

// ---------- Minha conta ----------
function abrirConfig() {
  const p = ctx.perfil;
  $('#cfg-conta').textContent = `${p.nome} · usuário ${p.usuario}`;
  $('#cfg-email').value = ctx.usuario?.email || '';
  $('#form-nomes').hidden = !ctx.admin;
  $('#cfg-nome1').value = ESPACOS.pessoal;
  $('#cfg-nome2').value = ESPACOS.escritorio;
  ['#cfg-senha-atual', '#cfg-senha-nova', '#cfg-senha-rep'].forEach((s) => { $(s).value = ''; });
  $('#cfg-nomes-erro').textContent = '';
  $('#cfg-senha-erro').textContent = '';
  $('#dlg-config').showModal();
}

async function salvarNomes(ev) {
  ev.preventDefault();
  const limpa = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 18);
  const n1 = limpa($('#cfg-nome1').value), n2 = limpa($('#cfg-nome2').value);
  const erro = $('#cfg-nomes-erro');
  if (!n1 || !n2) return (erro.textContent = 'Preencha os dois nomes.');
  if (n1.toLowerCase() === n2.toLowerCase()) return (erro.textContent = 'Use nomes diferentes para os dois espaços.');
  try {
    await ctx.api.salvarNomes({ pessoal: n1, escritorio: n2 });
    definirNomes({ pessoal: n1, escritorio: n2 });
    toast('Nomes salvos');
    if (rota === 'financeiro') financeiro.render();
  } catch (e) { erro.textContent = traduzErro(e); }
}

async function trocarSenha(ev) {
  ev.preventDefault();
  const atualS = $('#cfg-senha-atual').value, nova = $('#cfg-senha-nova').value, rep = $('#cfg-senha-rep').value;
  const erro = $('#cfg-senha-erro');
  if (nova.length < 8) return (erro.textContent = 'A nova senha precisa ter pelo menos 8 caracteres.');
  if (nova !== rep) return (erro.textContent = 'As duas senhas novas não são iguais.');
  if (nova === atualS) return (erro.textContent = 'A nova senha deve ser diferente da atual.');
  const btn = $('#form-senha [type=submit]'); btn.disabled = true; erro.textContent = '';
  try {
    await ctx.api.trocarSenha(atualS, nova);
    ['#cfg-senha-atual', '#cfg-senha-nova', '#cfg-senha-rep'].forEach((s) => { $(s).value = ''; });
    toast('Senha alterada');
  } catch (e) {
    const m = String(e?.message || e);
    if (/Invalid login/i.test(m)) erro.textContent = 'A senha atual está incorreta.';
    else if (/weak|short|characters/i.test(m)) erro.textContent = 'Senha fraca: use letras, números e símbolos.';
    else erro.textContent = traduzErro(e);
  } finally { btn.disabled = false; }
}

async function sair() {
  if (!confirm('Sair da conta?')) return;
  await ctx.api.sair();
  $$('dialog[open]').forEach((d) => d.close());
  Object.values(MODULOS).forEach((m) => m.mod.sair?.());
  ctx.perfil = null; ctx.usuario = null; rota = null;
  $('#conteudo').innerHTML = '';
  mostrarLogin();
}

// ---------- Eventos ----------
function ligarEventos() {
  // navegação (menu lateral, barra inferior, itens do "Mais", links internos)
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-rota]');
    if (r) { e.preventDefault(); irPara(r.dataset.rota); return; }
    const ir = e.target.closest('[data-ir]');
    if (ir) { irPara(ir.dataset.ir); return; }
  });

  $('#conteudo').addEventListener('click', async (e) => {
    if (e.target.closest('[data-rota],[data-ir]')) return;
    const mes = e.target.closest('[data-mes]');
    if (mes) { mudarMes(Number(mes.dataset.mes)); atual()?.render(); await atual()?.recarregar(); return; }
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'config') return abrirConfig();
    if (acao === 'sair') return sair();
    if (rota !== 'mais') atual()?.clique(e);
  });

  $('#btn-novo').addEventListener('click', () => atual()?.novo?.());
  $('#btn-avatar').addEventListener('click', abrirConfig);
  $('#chip-usuario').addEventListener('click', abrirConfig);
  $('#form-nomes').addEventListener('submit', salvarNomes);
  $('#form-senha').addEventListener('submit', trocarSenha);
  $('#btn-sair').addEventListener('click', sair);
  document.addEventListener('perfil-mudou', montarMenus);

  // troca de layout celular ↔ computador
  matchMedia('(min-width: 900px)').addEventListener('change', (ev) => {
    ctx.ehPc = ev.matches;
    if (!ctx.perfil) return;
    if (rota === 'mais' && ctx.ehPc) return irPara('financeiro');
    if (rota !== 'mais') atual()?.render();
  });

  // atualiza ao voltar para o app
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx.perfil && rota !== 'mais' && !$('dialog[open]')) atual()?.recarregar();
  });

  // login
  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#form-login button');
    btn.disabled = true;
    $('#login-erro').textContent = '';
    try {
      await ctx.api.entrar($('#login-usuario').value, $('#login-senha').value);
      $('#login-senha').value = '';
      await entrarNoApp();
    } catch (err) {
      $('#login-erro').textContent = traduzErro(err);
    } finally { btn.disabled = false; }
  });
  $('#login-usuario').addEventListener('input', (e) => {
    const v = e.target.value.replace(/\s/g, '').toLowerCase();
    if (v !== e.target.value) e.target.value = v;
  });
}

// Mostra na tela qualquer erro inesperado na abertura
function erroFatal(msg) { const c = $('#carregando'); if (c && !c.hidden) $('#carregando-erro').textContent = 'Erro ao iniciar: ' + msg; }
window.addEventListener('error', (e) => erroFatal(e.message));
window.addEventListener('unhandledrejection', (e) => erroFatal(e.reason?.message || e.reason));

if ('serviceWorker' in navigator && !DEMO) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}

iniciar();
