/*
  Conteúdo editável do site (conteudo/site.json → conteudo.js) e aprovação de produtos do Instagram
  (instagram/ajustes.json → instagram/posts.json + instagram.js).
*/
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { P, RAIZ, lerJson, gravarJson, reaplicar } from '../ferramentas/instagram-publicar.mjs';
import { Erro } from './auth.mjs';

const ARQ_SITE = P('conteudo', 'site.json');
const ARQ_ESTADO = path.join(RAIZ, 'admin', 'dados', 'publicacao.json');

/* ---------- catálogo (abas vindas das pastas de fotos) ---------- */
export async function lerCatalogo() {
  const js = await readFile(P('catalogo.js'), 'utf8');
  const i = js.indexOf('['), f = js.lastIndexOf(']');
  return JSON.parse(js.slice(i, f + 1));
}

/* ---------- conteúdo do site ---------- */
export const lerConteudo = () => lerJson(ARQ_SITE);

const texto = (v, max, obrig) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (obrig && !s) throw new Erro(400, 'Preencha todos os campos obrigatórios.');
  if (s.length > max) throw new Erro(400, `Texto longo demais (máximo ${max} caracteres).`);
  return s;
};
const url = v => { const s = texto(v, 300); if (s && !/^https:\/\/[^\s"<>]+$/.test(s)) throw new Erro(400, 'Os links precisam começar com https://'); return s; };

export function validarContato(c = {}) {
  const whatsapp = String(c.whatsapp || '').replace(/\D/g, '');
  if (!/^55\d{10,11}$/.test(whatsapp)) throw new Erro(400, 'WhatsApp: informe 55 + DDD + número, ex.: 5554991767566.');
  const email = texto(c.email, 120);
  if (email && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) throw new Erro(400, 'E-mail inválido.');
  return {
    whatsapp, telefone: texto(c.telefone, 40), email,
    endereco: texto(c.endereco, 160, true), cidade: texto(c.cidade, 160), referencia: texto(c.referencia, 200),
    horario: texto(c.horario, 120, true), horarioCurto: texto(c.horarioCurto, 20), mapa: texto(c.mapa, 200, true),
    instagram: url(c.instagram), facebook: url(c.facebook)
  };
}
export function validarQuemSomos(q = {}) {
  return { titulo: texto(q.titulo, 120, true), texto: texto(q.texto, 4000, true), citacao: texto(q.citacao, 300), area: texto(q.area, 20) };
}
export async function validarLinhas(linhas) {
  if (!Array.isArray(linhas)) throw new Erro(400, 'Lista de linhas inválida.');
  const cat = await lerCatalogo(), cfg = await lerJson(P('instagram', 'categorias.json'));
  const ids = new Set([...cat.map(c => c.id), ...cfg.abas.map(a => a.id)]);
  const vistos = new Set();
  return linhas.map(l => {
    if (!ids.has(l?.id) || vistos.has(l.id)) throw new Erro(400, 'Linha desconhecida ou repetida.');
    vistos.add(l.id);
    const capa = Number.isInteger(l.capa) && l.capa > 0 ? l.capa : 1;
    return { id: l.id, nome: texto(l.nome, 80, true), descricao: texto(l.descricao, 300), capa, visivel: l.visivel !== false };
  });
}

export async function salvarConteudo(parte, valor) {
  const site = await lerConteudo();
  site[parte] = valor;
  await gravarJson(ARQ_SITE, site);
  await writeFile(P('conteudo.js'), `/* Gerado pelo painel de administração (admin/) a partir de conteudo/site.json — não edite à mão. */\nwindow.SITE = ${JSON.stringify(site)};\n`, 'utf8');
  await marcarPendente(['conteudo/site.json', 'conteudo.js']);
  return site;
}

/* ---------- produtos do Instagram ---------- */
export async function listarProdutos() {
  const estado = await lerJson(P('instagram', 'posts.json'), { itens: [] });
  const cfg = await lerJson(P('instagram', 'categorias.json'));
  return { atualizado: estado.atualizado, abas: cfg.abas.map(({ id, nome }) => ({ id, nome })), itens: estado.itens.map(({ legenda, idApi, hashtags, ...i }) => ({ ...i, legenda })) };
}

export async function decidirProduto(codigo, { acao, aba, nome, vinculo }) {
  const estado = await lerJson(P('instagram', 'posts.json'), { itens: [] });
  const item = estado.itens.find(i => i.codigo === codigo);
  if (!item) throw new Erro(404, 'Post não encontrado.');
  const cfg = await lerJson(P('instagram', 'categorias.json'));
  const aj = await lerJson(P('instagram', 'ajustes.json'), {});
  for (const k of ['aprovar', 'ignorar']) aj[k] = (aj[k] || []).filter(c => c !== codigo);
  for (const k of ['aba', 'nome', 'vincular']) aj[k] ||= {};

  if (aba !== undefined) {
    if (aba && !cfg.abas.some(a => a.id === aba)) throw new Erro(400, 'Aba inválida.');
    if (aba && aba !== item.abaSugerida) aj.aba[codigo] = aba; else delete aj.aba[codigo];
  }
  if (nome !== undefined) {
    const n = texto(nome, 80);
    if (n && n !== item.nome) aj.nome[codigo] = n; else delete aj.nome[codigo];
  }
  if (vinculo !== undefined) {
    if (vinculo) {
      const cat = await lerCatalogo();
      if (!cat.some(c => c.itens.some(it => it.id === vinculo))) throw new Erro(400, 'Peça do site não encontrada.');
      aj.vincular[codigo] = vinculo;
    } else delete aj.vincular[codigo];
  }
  if (acao === 'aprovar') {
    const abaFinal = aj.aba[codigo] || item.abaSugerida;
    if (!abaFinal && !aj.vincular[codigo]) throw new Erro(400, 'Escolha a aba (ou a peça do site) antes de aprovar.');
    aj.aprovar.push(codigo);
  } else if (acao === 'rejeitar') aj.ignorar.push(codigo);
  else if (acao !== 'pendente') throw new Erro(400, 'Ação inválida.');

  await gravarJson(P('instagram', 'ajustes.json'), aj);
  const todos = await reaplicar();
  await marcarPendente(['instagram/ajustes.json', 'instagram/posts.json', 'instagram.js']);
  return todos.find(i => i.codigo === codigo);
}

/* ---------- publicação ---------- */
export const lerPublicacao = () => lerJson(ARQ_ESTADO, { pendentes: [], ultima: null });
async function marcarPendente(arquivos) {
  const e = await lerPublicacao();
  e.pendentes = [...new Set([...e.pendentes, ...arquivos])];
  await mkdir(path.dirname(ARQ_ESTADO), { recursive: true });
  await gravarJson(ARQ_ESTADO, e);
}

// Com GITHUB_TOKEN + GITHUB_REPO: um commit direto no GitHub (o Pages atualiza em ~1 min).
// Sem token: commit no Git local (GIT_BIN), e alguém envia com o GitHub Desktop.
export async function publicar(autor) {
  const e = await lerPublicacao();
  if (!e.pendentes.length) throw new Erro(400, 'Não há alterações para publicar.');
  const msg = `Painel: alterações de conteúdo por ${autor.usuario}`;
  const { GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH = 'main' } = process.env;
  let como;
  if (GITHUB_TOKEN && GITHUB_REPO) { await commitGitHub(GITHUB_REPO, GITHUB_BRANCH, GITHUB_TOKEN, e.pendentes, msg); como = 'github'; }
  else { await commitLocal(e.pendentes, msg); como = 'local'; }
  const r = { pendentes: [], ultima: { em: new Date().toISOString(), por: autor.usuario, arquivos: e.pendentes, como } };
  await gravarJson(ARQ_ESTADO, r);
  return r;
}

async function commitGitHub(repo, branch, token, arquivos, msg) {
  const api = async (metodo, caminho, corpo) => {
    const r = await fetch(`https://api.github.com/repos/${repo}/${caminho}`, {
      method: metodo, body: corpo && JSON.stringify(corpo),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'roloff-painel' }
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Erro(502, `GitHub respondeu ${r.status}: ${j.message || 'erro'}`);
    return j;
  };
  const ref = await api('GET', `git/ref/heads/${branch}`);
  const base = await api('GET', `git/commits/${ref.object.sha}`);
  const tree = [];
  for (const a of arquivos) {
    if (!existsSync(P(a))) continue;
    const blob = await api('POST', 'git/blobs', { content: (await readFile(P(a))).toString('base64'), encoding: 'base64' });
    tree.push({ path: a, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const novaArvore = await api('POST', 'git/trees', { base_tree: base.tree.sha, tree });
  const commit = await api('POST', 'git/commits', { message: msg, tree: novaArvore.sha, parents: [ref.object.sha] });
  await api('PATCH', `git/refs/heads/${branch}`, { sha: commit.sha });
}

function commitLocal(arquivos, msg) {
  const git = process.env.GIT_BIN || 'git';
  const rodar = args => new Promise((ok, falha) => execFile(git, args, { cwd: RAIZ }, (e, out, err) => e ? falha(new Erro(500, `Git: ${(err || e.message).trim()}`)) : ok(out)));
  return rodar(['add', '--', ...arquivos]).then(() => rodar(['commit', '-m', msg, '--', ...arquivos]));
}
