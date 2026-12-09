// Utilidades e estado compartilhado por todos os módulos.
// IMPORTANTE: todos os arquivos importam este módulo com o MESMO endereço (com ?v=),
// senão o navegador cria cópias separadas do estado.

export const DOMINIO_LOGIN = 'martuchellijoao.github.io'; // igual ao da função "usuarios"
export const DEMO = new URLSearchParams(location.search).has('demo');

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const pct = (n) => `${Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const p2 = (n) => String(n).padStart(2, '0');
export const isoLocal = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const hoje = () => isoLocal(new Date());
export const dataDe = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
export const diaCurto = (iso) => dataDe(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
export const inicial = (s) => esc(String(s || '?').trim().charAt(0).toUpperCase());

export function parseValor(txt) {
  let s = String(txt).replace(/R\$|\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
export const formatarValorInput = (n) => Number(n).toFixed(2).replace('.', ',');

export function emailDoLogin(login) {
  const x = String(login).trim().toLowerCase();
  return x.includes('@') ? x : `${x}@${DOMINIO_LOGIN}`;
}

// ---------- Estado global ----------
export const ctx = {
  api: null,
  perfil: null,        // { user_id, nome, usuario, papel, ativo }
  usuario: null,       // usuário do Supabase Auth
  mes: hoje().slice(0, 7),
  ehPc: matchMedia('(min-width: 900px)').matches,
  get admin() { return ctx.perfil?.papel === 'admin'; },
};

export function intervaloMes(mes = ctx.mes) {
  const [a, m] = mes.split('-').map(Number);
  return [isoLocal(new Date(a, m - 1, 1)), isoLocal(new Date(a, m, 0))];
}
export function nomeMes(mes = ctx.mes) {
  const [a, m] = mes.split('-').map(Number);
  const n = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} de ${a}`;
}
export function mudarMes(delta) {
  const [a, m] = ctx.mes.split('-').map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  ctx.mes = `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
}
export const barraMes = () => `
  <div class="mes">
    <button class="icone" data-mes="-1" aria-label="Mês anterior"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>
    <strong>${nomeMes()}</strong>
    <button class="icone" data-mes="1" aria-label="Próximo mês"><svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg></button>
  </div>`;

// ---------- Preferências locais (só conveniência) ----------
export function lerPref(k, padrao) { try { return localStorage.getItem('fin.' + k) || padrao; } catch { return padrao; } }
export function salvarPref(k, v) { try { localStorage.setItem('fin.' + k, v); } catch { /* ignora */ } }

// ---------- Avisos ----------
export function toast(msg) {
  const t = $('#toast');
  // dentro de uma janela aberta, o aviso precisa ficar dentro dela para aparecer por cima
  const aberta = $('dialog[open]');
  const destino = aberta || document.body;
  if (t.parentElement !== destino) destino.appendChild(t);
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

export function traduzErro(e) {
  const m = String(e?.message || e);
  if (/Invalid login/i.test(m)) return 'Usuário ou senha incorretos.';
  if (/banned/i.test(m)) return 'Este usuário está desativado. Fale com o administrador.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Sem conexão. Tente novamente.';
  if (/categorias_nome_unico|comissao_tipos_nome_unico|duplicate/i.test(m)) return 'Já existe um item com esse nome.';
  if (/row-level security|permission denied/i.test(m)) return 'Você não tem permissão para isso.';
  if (/rate limit/i.test(m)) return 'Muitas tentativas. Aguarde um pouco.';
  if (/Tipo de serviço inválido/i.test(m)) return 'Tipo de serviço inválido ou arquivado.';
  return 'Erro: ' + m;
}

// Fecha janelas ao tocar fora ou no X
export function ligarDialogos() {
  $$('dialog').forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-fechar]')) d.close(); });
  });
}

// Mostra uma linha "✓ Salvo: ..." piscando dentro do formulário
export function mostrarSalvo(el, texto) {
  el.textContent = texto;
  el.hidden = false;
  el.classList.remove('pisca');
  void el.offsetWidth;
  el.classList.add('pisca');
}

// Seleciona chips de um segmento
export const marcarSeg = (sel, attr, valor) =>
  $$(`${sel} [data-${attr}]`).forEach((b) => b.classList.toggle('ativo', b.dataset[attr] === valor));

// Link "‹ Voltar" para a tela de cima
export const voltar = (rota, rotulo) =>
  `<button class="voltar" data-rota="${rota}"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>${rotulo}</button>`;

export const ICONES = {
  financeiro: '<path d="M3 10h18M5 6h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 15h4"/>',
  comissoes: '<path d="M19 5 5 19M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/>',
  usuarios: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6"/>',
  mais: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  cadastros: '<path d="M4 4h16v4H4zM4 10h16v4H4zM4 16h16v4H4z"/>',
  categorias: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01"/>',
  config: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  sair: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/>',
  mais_sinal: '<path d="M12 5v14M5 12h14"/>',
  seta: '<path d="M9 18l6-6-6-6"/>',
};
export const icone = (nome) => `<svg viewBox="0 0 24 24">${ICONES[nome]}</svg>`;
