// Módulo Usuários — só administrador. Tudo passa pela função "usuarios" no servidor.
import { $, ctx, esc, inicial, toast, traduzErro, marcarSeg, icone, voltar } from './base.js?v=7';

const st = { lista: [], carregando: false, erro: '' };
const PAPEIS = { admin: 'Administrador', funcionario: 'Funcionário' };

async function carregar() {
  st.carregando = true; st.erro = '';
  try { st.lista = (await ctx.api.admin('listar')).usuarios || []; }
  catch (e) { st.erro = e.message || String(e); }
  st.carregando = false;
}

function quando(iso) {
  if (!iso) return 'Nunca entrou';
  const d = new Date(iso);
  return 'Último acesso ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function render() {
  const el = $('#conteudo');
  const ordem = [...st.lista].sort((a, b) => (b.eu - a.eu) || (a.sem_perfil - b.sem_perfil) || String(a.nome).localeCompare(String(b.nome)));
  let corpo;
  if (st.erro) corpo = `<div class="cartao vazio mt">${esc(st.erro)}</div>`;
  else if (st.carregando && !st.lista.length) corpo = '<div class="cartao vazio mt">Carregando…</div>';
  else {
    corpo = `<div class="lista">${ordem.map((u) => {
      const nome = u.sem_perfil ? (u.email_antigo || 'Conta sem perfil') : u.nome;
      const sub = u.sem_perfil ? 'Conta antiga sem perfil · sem acesso' : `${u.usuario}${u.eu ? ' · você' : ''} · ${quando(u.ultimo_acesso)}`;
      const selos = [
        u.papel ? `<span class="selo ${u.papel}">${PAPEIS[u.papel]}</span>` : '',
        !u.ativo ? '<span class="selo inativo">Desativado</span>' : '',
        u.login_pendente ? '<span class="selo pendente">Login pendente</span>' : '',
      ].join('');
      return `<button class="item" data-usr="${esc(u.id)}">
        <span class="bolinha ${u.sem_perfil ? 'cinza' : u.papel === 'admin' ? 'azul' : 'verde'}">${inicial(nome)}</span>
        <span class="item-meio"><b>${esc(nome)}</b><small>${esc(sub)}</small></span>
        <span class="selos">${selos}</span>
      </button>`; }).join('')}</div>`;
  }
  el.innerHTML = `
    ${voltar('cadastros', 'Cadastros')}
    <div class="cab">
      <h1 class="cab-tit mostrar">Usuários</h1>
      <button class="btn btn-primario btn-cab" data-acao="novo">${icone('mais_sinal')}Novo usuário</button>
    </div>
    <div class="corpo"><div class="estreito">
      ${corpo}
      <p class="nota">O usuário entra no app só com o <b>nome de usuário</b> e a senha. Se alguém esquecer a senha, abra o usuário e use <b>Redefinir senha</b>.</p>
    </div></div>`;
}

// ---------------- Formulário ----------------
let edit = null; // usuário em edição (null = novo)
let papelSel = 'funcionario';

function abrir(u = null) {
  edit = u;
  papelSel = u?.papel || 'funcionario';
  $('#usr-titulo').textContent = u ? (u.sem_perfil ? 'Configurar conta antiga' : 'Editar usuário') : 'Novo usuário';
  $('#usr-aviso').hidden = !u?.sem_perfil;
  $('#usr-aviso').textContent = u?.sem_perfil ? `Conta antiga (${u.email_antigo}). Ela não tem acesso ao app. Exclua, ou defina nome, usuário e perfil para liberar o acesso.` : '';
  $('#usr-nome').value = u?.nome ?? '';
  $('#usr-usuario').value = u?.usuario ?? '';
  $('#usr-senha-campo').hidden = !!u;
  $('#usr-senha').value = '';
  $('#usr-senha').required = !u;
  marcarSeg('#usr-papel', 'papel', papelSel);
  $('#usr-papel').hidden = !!u?.eu;   // você continua administrador
  $('#usr-papel-rot').hidden = !!u?.eu;
  $('#usr-salvar').textContent = u ? 'Salvar' : 'Criar usuário';
  $('#usr-erro').textContent = '';
  // ações extras só na edição
  const extras = !!u;
  $('#usr-extras').hidden = !extras;
  if (extras) {
    $('#usr-nova-senha').value = '';
    $('#usr-bloco-senha').hidden = !!u.sem_perfil;
    $('#usr-ativar').hidden = !!u.eu || !!u.sem_perfil;
    $('#usr-ativar').textContent = u.ativo ? 'Desativar usuário' : 'Reativar usuário';
    $('#usr-excluir').hidden = !!u.eu;
    $('#usr-extras-erro').textContent = '';
  }
  $('#dlg-usr').showModal();
  if (!u) setTimeout(() => $('#usr-nome').focus(), 50);
}

async function salvar(ev) {
  ev.preventDefault();
  const nome = $('#usr-nome').value.trim().replace(/\s+/g, ' ');
  const usuario = $('#usr-usuario').value.trim().toLowerCase();
  const erro = $('#usr-erro');
  if (!nome) return (erro.textContent = 'Informe o nome.');
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return (erro.textContent = 'Usuário: de 3 a 30 caracteres, só letras minúsculas, números, ponto, hífen ou _ (sem espaço nem acento).');
  if (!edit && $('#usr-senha').value.length < 8) return (erro.textContent = 'A senha precisa ter pelo menos 8 caracteres.');
  const btn = $('#usr-salvar'); btn.disabled = true; erro.textContent = '';
  try {
    if (edit) {
      await ctx.api.admin('editar', { id: edit.id, nome, usuario, papel: edit.eu ? 'admin' : papelSel });
      if (edit.eu) { ctx.perfil.nome = nome; ctx.perfil.usuario = usuario; document.dispatchEvent(new CustomEvent('perfil-mudou')); }
      toast('Usuário atualizado');
    } else {
      await ctx.api.admin('criar', { nome, usuario, senha: $('#usr-senha').value, papel: papelSel });
      toast(`Usuário ${usuario} criado`);
    }
    $('#dlg-usr').close();
    await carregar(); render();
  } catch (e) { erro.textContent = e.message || traduzErro(e); } finally { btn.disabled = false; }
}

async function redefinirSenha() {
  const senha = $('#usr-nova-senha').value;
  const erro = $('#usr-extras-erro');
  if (senha.length < 8) return (erro.textContent = 'A nova senha precisa ter pelo menos 8 caracteres.');
  try {
    await ctx.api.admin('senha', { id: edit.id, senha });
    $('#usr-nova-senha').value = ''; erro.textContent = '';
    toast('Senha redefinida. Passe a nova senha para o usuário.');
  } catch (e) { erro.textContent = e.message || traduzErro(e); }
}

async function alternarAtivo() {
  const ativar = !edit.ativo;
  if (!ativar && !confirm(`Desativar ${edit.nome}? Ele não conseguirá mais entrar, mas os lançamentos dele continuam guardados.`)) return;
  try {
    await ctx.api.admin('ativo', { id: edit.id, ativo: ativar });
    $('#dlg-usr').close(); toast(ativar ? 'Usuário reativado' : 'Usuário desativado');
    await carregar(); render();
  } catch (e) { $('#usr-extras-erro').textContent = e.message || traduzErro(e); }
}

async function excluir() {
  const nome = edit.nome || edit.email_antigo || 'esta conta';
  if (!confirm(`Excluir ${nome}?\n\nTODOS os dados dessa conta (lançamentos e comissões) serão apagados e isso não pode ser desfeito.\n\nSe quiser só bloquear o acesso e manter o histórico, use "Desativar".`)) return;
  try {
    await ctx.api.admin('excluir', { id: edit.id });
    $('#dlg-usr').close(); toast('Usuário excluído');
    await carregar(); render();
  } catch (e) { $('#usr-extras-erro').textContent = e.message || traduzErro(e); }
}

export const usuarios = {
  id: 'usuarios',
  titulo: 'Usuários',
  async abrir() { render(); await carregar(); render(); },
  async recarregar() { await carregar(); render(); },
  render,
  novo() { abrir(); },
  clique(e) {
    const u = e.target.closest('[data-usr]');
    if (u) return abrir(st.lista.find((x) => x.id === u.dataset.usr));
    if (e.target.closest('[data-acao="novo"]')) abrir();
  },
  ligar() {
    $('#usr-papel').addEventListener('click', (e) => {
      const b = e.target.closest('[data-papel]'); if (!b) return;
      papelSel = b.dataset.papel; marcarSeg('#usr-papel', 'papel', papelSel);
    });
    $('#usr-usuario').addEventListener('input', (e) => {
      const v = e.target.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9._-]/g, '');
      if (v !== e.target.value) e.target.value = v;
    });
    $('#form-usr').addEventListener('submit', salvar);
    $('#usr-btn-senha').addEventListener('click', redefinirSenha);
    $('#usr-ativar').addEventListener('click', alternarAtivo);
    $('#usr-excluir').addEventListener('click', excluir);
  },
  sair() { st.lista = []; },
};
