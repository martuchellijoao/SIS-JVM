// Acesso aos dados: Supabase de verdade ou modo demonstração (index.html?demo)
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js?v=7';
import { DEMO, emailDoLogin, isoLocal } from './base.js?v=7';

export async function criarApi() {
  if (DEMO) return apiDemo();
  if (!SUPABASE_URL || SUPABASE_URL.includes('SEU-PROJETO')) {
    throw new Error('Configure o arquivo config.js com os dados do Supabase.');
  }
  const { createClient } = await import('../supabase.js?v=7');
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const meuId = async () => (await sb.auth.getSession()).data.session?.user?.id;

  return {
    // ----- conta -----
    async sessao() { return ok(await sb.auth.getSession()).session; },
    async entrar(login, senha) { return ok(await sb.auth.signInWithPassword({ email: emailDoLogin(login), password: senha })); },
    async sair() { await sb.auth.signOut(); },
    async usuario() { return ok(await sb.auth.getUser()).user; },
    async meuPerfil() {
      const id = await meuId();
      return ok(await sb.from('perfis').select('user_id,nome,usuario,papel,ativo').eq('user_id', id).maybeSingle());
    },
    async salvarNomes(espacos) { return ok(await sb.auth.updateUser({ data: { espacos } })); },
    async trocarSenha(atual, nova) {
      const { user } = ok(await sb.auth.getUser());
      ok(await sb.auth.signInWithPassword({ email: user.email, password: atual }));
      return ok(await sb.auth.updateUser({ password: nova }));
    },

    // ----- financeiro -----
    async contarCategorias() {
      const { count, error } = await sb.from('categorias').select('id', { count: 'exact', head: true });
      if (error) throw error;
      return count;
    },
    async categorias(espaco) {
      return ok(await sb.from('categorias').select('id,nome,tipo,arquivada').eq('espaco', espaco).order('nome'));
    },
    async criarCategorias(lista) { return ok(await sb.from('categorias').insert(lista)); },
    async editarCategoria(id, patch) { return ok(await sb.from('categorias').update(patch).eq('id', id)); },
    async lancamentos(espaco, de, ate) {
      return ok(await sb.from('lancamentos')
        .select('id,categoria_id,tipo,valor,data,descricao')
        .eq('espaco', espaco).gte('data', de).lte('data', ate)
        .order('data', { ascending: false }).order('criado_em', { ascending: false }));
    },
    async salvarLancamento({ id, ...dados }) {
      return ok(id
        ? await sb.from('lancamentos').update(dados).eq('id', id)
        : await sb.from('lancamentos').insert(dados));
    },
    async excluirLancamento(id) { return ok(await sb.from('lancamentos').delete().eq('id', id)); },

    // ----- comissões -----
    async tipos() {
      return ok(await sb.from('comissao_tipos').select('id,nome,percentual,ativo').order('nome'));
    },
    async salvarTipo({ id, ...dados }) {
      return ok(id
        ? await sb.from('comissao_tipos').update(dados).eq('id', id)
        : await sb.from('comissao_tipos').insert(dados));
    },
    async funcionarios() {
      return ok(await sb.from('perfis').select('user_id,nome,usuario,ativo').eq('papel', 'funcionario').order('nome'));
    },
    async comissoes(de, ate, funcionarioId = null) {
      let q = sb.from('comissoes')
        .select('id,funcionario_id,tipo_id,data,descricao,valor,percentual,valor_comissao')
        .gte('data', de).lte('data', ate)
        .order('data', { ascending: false }).order('criado_em', { ascending: false });
      if (funcionarioId) q = q.eq('funcionario_id', funcionarioId);
      return ok(await q);
    },
    async salvarComissao({ id, ...dados }) {
      return ok(id
        ? await sb.from('comissoes').update(dados).eq('id', id).select('percentual,valor_comissao').single()
        : await sb.from('comissoes').insert(dados).select('percentual,valor_comissao').single());
    },
    async excluirComissao(id) { return ok(await sb.from('comissoes').delete().eq('id', id)); },

    // ----- usuários (função no servidor) -----
    async admin(acao, dados = {}) {
      const { data, error } = await sb.functions.invoke('usuarios', { body: { acao, ...dados } });
      if (error) {
        const status = error.context?.status;
        let msg = null;
        try { msg = (await error.context.json())?.erro; } catch { /* ignora */ }
        if (msg) throw new Error(msg);
        if (status === 404) throw new Error('A função "usuarios" ainda não foi instalada no Supabase.');
        throw new Error(error.message || 'Falha ao falar com o servidor.');
      }
      if (data?.erro) throw new Error(data.erro);
      return data;
    },
  };
}

// =====================================================================
//  Modo demonstração: dados fictícios só na memória.
//  index.html?demo          → entra como administrador
//  (no login digite "darlan" para ver como funcionário)
// =====================================================================
function apiDemo() {
  let sessao = null, seq = 0;
  const uid = () => 'd' + (++seq);
  const espera = (ms = 80) => new Promise((r) => setTimeout(r, ms));
  const d = new Date();
  const dia = (n) => isoLocal(new Date(d.getFullYear(), d.getMonth(), Math.max(1, Math.min(n, d.getDate()))));

  const users = [
    { id: 'u-joao', nome: 'João', usuario: 'joao', papel: 'admin', ativo: true, senha: 'x', ultimo: new Date().toISOString() },
    { id: 'u-darlan', nome: 'Darlan', usuario: 'darlan', papel: 'funcionario', ativo: true, senha: 'x', ultimo: null },
    { id: 'u-amigo', nome: null, usuario: null, papel: null, ativo: true, email: 'amigo@gmail.com', ultimo: null },
  ];
  const meta = {};
  const cats = [], lancs = [];
  const addCat = (espaco, nome, tipo) => { const c = { id: uid(), espaco, nome, tipo, arquivada: false }; cats.push(c); return c; };
  [['Combustível', 'saida'], ['Lanches', 'saida'], ['Bar', 'saida'], ['Contas', 'saida'], ['Veículo', 'saida'], ['Salário', 'entrada']]
    .forEach(([n, t]) => addCat('pessoal', n, t));
  addCat('escritorio', 'Serviços', 'entrada'); addCat('escritorio', 'Equipamentos', 'saida'); addCat('escritorio', 'Internet', 'saida');
  const catN = (n) => cats.find((c) => c.nome === n);
  [['Salário', 4200, 5, ''], ['Combustível', 180, 3, 'Posto'], ['Combustível', 150, 1, ''], ['Lanches', 32.5, 4, ''],
   ['Bar', 85, 2, 'Sexta'], ['Contas', 310.4, 5, 'Luz e internet'], ['Veículo', 240, 1, 'Troca de óleo'],
   ['Serviços', 1500, 2, 'Instalação CFTV'], ['Equipamentos', 620, 3, 'Switch'], ['Internet', 120, 4, '']]
    .forEach(([n, v, di, ds]) => { const c = catN(n); lancs.push({ id: uid(), espaco: c.espaco, categoria_id: c.id, tipo: c.tipo, valor: v, data: dia(di), descricao: ds }); });

  const tipos = [
    { id: 't-google', nome: 'Conta Google', percentual: 50, ativo: true },
    { id: 't-impr', nome: 'Impressoras', percentual: 20, ativo: true },
  ];
  const coms = [];
  const addCom = (func, tipo, valor, di, desc) => {
    const t = tipos.find((x) => x.id === tipo);
    coms.push({ id: uid(), funcionario_id: func, tipo_id: tipo, data: dia(di), descricao: desc, valor, percentual: t.percentual,
      valor_comissao: Math.round(valor * t.percentual) / 100 });
  };
  addCom('u-darlan', 't-google', 80, 4, 'Recuperação conta Maria');
  addCom('u-darlan', 't-impr', 150, 3, 'Manutenção Epson L3250');
  addCom('u-darlan', 't-google', 60, 3, 'Configuração celular');
  addCom('u-darlan', 't-impr', 120, 2, 'Troca de cabeçote');
  addCom('u-darlan', 't-google', 100, 1, 'Criação de conta empresa');

  const eu = () => users.find((u) => u.id === sessao);
  const admin = () => eu()?.papel === 'admin';
  const proibido = () => { throw new Error('permission denied'); };
  const ordenar = (a) => a.sort((x, y) => y.data.localeCompare(x.data));

  return {
    async sessao() { return sessao ? { user: { id: sessao } } : null; },
    async entrar(login) {
      await espera();
      const l = String(login).trim().toLowerCase().split('@')[0];
      const u = users.find((x) => x.usuario === l) || users[0];
      if (!u.ativo) throw new Error('User is banned');
      sessao = u.id; u.ultimo = new Date().toISOString();
    },
    async sair() { sessao = null; },
    async usuario() { return { id: sessao, email: `${eu()?.usuario}@demo`, user_metadata: meta[sessao] || {} }; },
    async meuPerfil() { const u = eu(); return u?.papel ? { user_id: u.id, nome: u.nome, usuario: u.usuario, papel: u.papel, ativo: u.ativo } : null; },
    async salvarNomes(e) { meta[sessao] = { ...(meta[sessao] || {}), espacos: e }; },
    async trocarSenha(atual) { await espera(); if (!atual) throw new Error('Invalid login credentials'); },

    async contarCategorias() { if (!admin()) proibido(); return cats.length; },
    async categorias(e) { if (!admin()) proibido(); return cats.filter((c) => c.espaco === e).sort((a, b) => a.nome.localeCompare(b.nome)); },
    async criarCategorias(l) { if (!admin()) proibido(); l.forEach((c) => addCat(c.espaco, c.nome, c.tipo)); },
    async editarCategoria(id, p) { if (!admin()) proibido(); Object.assign(cats.find((c) => c.id === id), p); },
    async lancamentos(e, de, ate) { if (!admin()) proibido(); return ordenar(lancs.filter((l) => l.espaco === e && l.data >= de && l.data <= ate)); },
    async salvarLancamento({ id, ...dados }) {
      if (!admin()) proibido();
      const c = cats.find((x) => x.id === dados.categoria_id);
      const reg = { ...dados, espaco: c.espaco, tipo: c.tipo };
      if (id) Object.assign(lancs.find((l) => l.id === id), reg); else lancs.push({ id: uid(), ...reg });
    },
    async excluirLancamento(id) { lancs.splice(lancs.findIndex((l) => l.id === id), 1); },

    async tipos() { return [...tipos].sort((a, b) => a.nome.localeCompare(b.nome)); },
    async salvarTipo({ id, ...dados }) {
      if (!admin()) proibido();
      if (id) Object.assign(tipos.find((t) => t.id === id), dados);
      else tipos.push({ id: uid(), ativo: true, ...dados });
    },
    async funcionarios() {
      if (!admin()) return [];
      return users.filter((u) => u.papel === 'funcionario').map((u) => ({ user_id: u.id, nome: u.nome, usuario: u.usuario, ativo: u.ativo }));
    },
    async comissoes(de, ate, func) {
      return ordenar(coms.filter((c) => c.data >= de && c.data <= ate
        && (admin() ? (!func || c.funcionario_id === func) : c.funcionario_id === sessao)));
    },
    async salvarComissao({ id, ...dados }) {
      await espera(60);
      if (!admin()) dados.funcionario_id = sessao;
      const atual = id && coms.find((c) => c.id === id);
      const t = tipos.find((x) => x.id === dados.tipo_id && x.ativo);
      if (!t) throw new Error('Tipo de serviço inválido');
      const percentual = atual && atual.tipo_id === dados.tipo_id ? atual.percentual : t.percentual;
      const reg = { ...dados, percentual, valor_comissao: Math.round(dados.valor * percentual) / 100 };
      if (atual) Object.assign(atual, reg); else coms.push({ id: uid(), ...reg });
      return { percentual, valor_comissao: reg.valor_comissao };
    },
    async excluirComissao(id) { coms.splice(coms.findIndex((c) => c.id === id), 1); },

    async admin(acao, dados = {}) {
      await espera(120);
      if (!admin()) throw new Error('Apenas o administrador pode gerenciar usuários.');
      const alvo = users.find((u) => u.id === dados.id);
      const dup = (usuario, id) => users.some((u) => u.usuario === usuario && u.id !== id);
      if (acao === 'listar') {
        return { usuarios: users.map((u) => ({ id: u.id, nome: u.nome, usuario: u.usuario, papel: u.papel, ativo: u.ativo,
          sem_perfil: !u.papel, email_antigo: u.papel ? null : u.email, login_pendente: false, ultimo_acesso: u.ultimo, eu: u.id === sessao })) };
      }
      if (acao === 'criar') {
        if (!/^[a-z0-9._-]{3,30}$/.test(dados.usuario || '')) throw new Error('Usuário: de 3 a 30 caracteres, só letras minúsculas, números, ponto, hífen ou _.');
        if (dup(dados.usuario)) throw new Error('Já existe alguém com esse usuário.');
        if ((dados.senha || '').length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
        users.push({ id: uid(), nome: dados.nome, usuario: dados.usuario, papel: dados.papel, ativo: true, ultimo: null });
        return { ok: true };
      }
      if (!alvo) throw new Error('Usuário não encontrado.');
      if (acao === 'editar') {
        if (dup(dados.usuario, alvo.id)) throw new Error('Já existe alguém com esse usuário.');
        if (alvo.id === sessao && dados.papel !== 'admin') throw new Error('Você não pode tirar o seu próprio acesso de administrador.');
        Object.assign(alvo, { nome: dados.nome, usuario: dados.usuario, papel: dados.papel });
        return { ok: true };
      }
      if (acao === 'senha') { if ((dados.senha || '').length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.'); return { ok: true }; }
      if (acao === 'ativo') { if (alvo.id === sessao) throw new Error('Você não pode desativar a sua própria conta.'); alvo.ativo = dados.ativo; return { ok: true }; }
      if (acao === 'excluir') {
        if (alvo.id === sessao) throw new Error('Você não pode excluir a sua própria conta.');
        users.splice(users.indexOf(alvo), 1);
        for (let i = coms.length - 1; i >= 0; i--) if (coms[i].funcionario_id === alvo.id) coms.splice(i, 1);
        return { ok: true };
      }
      throw new Error('Ação desconhecida.');
    },
  };
}

