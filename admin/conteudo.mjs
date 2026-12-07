/*
  Conteúdo editável do site e aprovação de produtos do Instagram.

  As edições ficam em RASCUNHO (dentro de ADMIN_DADOS, que no servidor online é o disco persistente) e só mudam
  o site ao publicar. Rascunhos guardados: conteudo/site.json e instagram/ajustes.json. Os arquivos derivados
  (conteudo.js, instagram/posts.json, instagram.js) são gerados na hora: para a pré-visualização e na publicação.

  Publicar:
    com GITHUB_TOKEN + GITHUB_REPO → um commit direto no GitHub, gerado a partir da versão mais nova do repositório
                                     (o GitHub Pages atualiza o site; o servidor online reinstala a nova versão)
    sem token                      → grava os arquivos na pasta do site e faz commit no Git local (GIT_BIN)
*/
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { P, RAIZ, lerJson, gravarJson, gerarInstagram } from '../ferramentas/instagram-publicar.mjs';
import { Erro, DADOS } from './auth.mjs';

const RASCUNHO = path.join(DADOS, 'rascunho');
const ARQ_ESTADO = path.join(DADOS, 'publicacao.json');
const SITE = 'conteudo/site.json', AJUSTES = 'instagram/ajustes.json';
const rasc = rel => path.join(RASCUNHO, rel);

const lerFonte = async rel => lerJson(existsSync(rasc(rel)) ? rasc(rel) : P(rel), rel === AJUSTES ? {} : undefined);
async function gravarRascunho(rel, dados) { await mkdir(path.dirname(rasc(rel)), { recursive: true }); await gravarJson(rasc(rel), dados); }
// Fotos novas do banner ficam no rascunho até publicar; só as que o banner usa entram na publicação
async function fotosPendentes() {
  if (!existsSync(rasc(SITE))) return [];
  const site = await lerJson(rasc(SITE));
  return (site.banner || []).map(b => b.img).filter(img => existsSync(rasc(img)));
}
export const pendentes = async () => [...[SITE, AJUSTES].filter(rel => existsSync(rasc(rel))), ...await fotosPendentes()];
// Caminho de um arquivo do site considerando o rascunho (para a pré-visualização e o painel)
export const arquivoAtual = rel => existsSync(rasc(rel)) ? rasc(rel) : P(rel);
const IMG_OK = /^img\/(hero|catalogo)\/[a-z0-9][a-z0-9\-]*(\/[a-z0-9][a-z0-9\-]*)?\.jpg$/;

/* ---------- banner (três fotos do topo) ---------- */
export async function salvarFotoRascunho(rel, dados) {
  if (!IMG_OK.test(rel)) throw new Erro(400, 'Nome de arquivo inválido.');
  await mkdir(path.dirname(rasc(rel)), { recursive: true });
  await writeFile(rasc(rel), dados);
}
export function validarBanner(lista) {
  if (!Array.isArray(lista) || lista.length !== 3) throw new Erro(400, 'O banner tem três fotos.');
  return lista.map(b => {
    const img = String(b?.img || '');
    if (!IMG_OK.test(img) || !existsSync(arquivoAtual(img))) throw new Erro(400, 'Foto do banner não encontrada.');
    const m = String(b.foco || '50% 50%').match(/^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/);
    if (!m || +m[1] > 100 || +m[2] > 100) throw new Erro(400, 'Enquadramento inválido.');
    return { img, foco: `${+m[1]}% ${+m[2]}%`, alt: texto(b.alt, 150) };
  });
}
export const modoGitHub = () => !!(process.env.GITHUB_TOKEN && process.env.GITHUB_REPO);

/* ---------- catálogo (abas vindas das pastas de fotos) ---------- */
export async function lerCatalogo() {
  const js = await readFile(P('catalogo.js'), 'utf8');
  return JSON.parse(js.slice(js.indexOf('['), js.lastIndexOf(']') + 1));
}

/* ---------- conteúdo do site ---------- */
export const lerConteudo = () => lerFonte(SITE);
export const conteudoJs = site => `/* Gerado pelo painel de administração (admin/) a partir de conteudo/site.json — não edite à mão. */\nwindow.SITE = ${JSON.stringify(site)};\n`;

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
    if (!AMBIENTES.includes(l.ambiente)) throw new Erro(400, 'Escolha o ambiente (externo ou interno) de cada linha.');
    return { id: l.id, nome: texto(l.nome, 80, true), descricao: texto(l.descricao, 300), capa, visivel: l.visivel !== false, ambiente: l.ambiente };
  });
}
export const AMBIENTES = ['externo', 'interno'];
export function validarAmbientes(lista) {
  if (!Array.isArray(lista) || lista.length !== AMBIENTES.length) throw new Erro(400, 'Lista de ambientes inválida.');
  return AMBIENTES.map(id => {
    const a = lista.find(x => x?.id === id) || {};
    return { id, nome: texto(a.nome, 30, true), titulo: texto(a.titulo, 80, true), descricao: texto(a.descricao, 300) };
  });
}

export async function salvarConteudo(parte, valor) {
  const site = await lerConteudo();
  if (parte === null) Object.assign(site, valor); else site[parte] = valor;
  await gravarRascunho(SITE, site);
  return site;
}

/* ---------- produtos do Instagram ---------- */
async function produtosAtuais() {
  const estado = await lerJson(P('instagram', 'posts.json'), { itens: [] });
  const cfg = await lerJson(P('instagram', 'categorias.json'));
  return { estado, cfg, ger: gerarInstagram(estado, await lerFonte(AJUSTES), cfg) };
}
export async function listarProdutos() {
  const { estado, cfg, ger } = await produtosAtuais();
  return { atualizado: estado.atualizado, abas: cfg.abas.map(({ id, nome, ambiente }) => ({ id, nome, ambiente: ambiente || 'externo' })), itens: ger.itens.map(({ idApi, hashtags, ...i }) => i) };
}

export async function decidirProduto(codigo, { acao, aba, nome, vinculo }) {
  const { cfg, ger } = await produtosAtuais();
  const item = ger.itens.find(i => i.codigo === codigo);
  if (!item) throw new Erro(404, 'Post não encontrado.');
  const aj = await lerFonte(AJUSTES);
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
    if (!(aj.aba[codigo] || item.abaSugerida) && !aj.vincular[codigo]) throw new Erro(400, 'Escolha a aba (ou a peça do site) antes de aprovar.');
    aj.aprovar.push(codigo);
  } else if (acao === 'rejeitar') aj.ignorar.push(codigo);
  else if (acao !== 'pendente') throw new Erro(400, 'Ação inválida.');

  await gravarRascunho(AJUSTES, aj);
  return (await produtosAtuais()).ger.itens.find(i => i.codigo === codigo);
}

/* ---------- pré-visualização (gera os arquivos do site com os rascunhos) ---------- */
export async function previa(arquivo) {
  if (arquivo === 'conteudo.js') return conteudoJs(await lerConteudo());
  if (arquivo === 'instagram.js') return (await produtosAtuais()).ger.js;
  return null;
}

/* ---------- publicação ---------- */
export async function lerPublicacao() {
  const e = await lerJson(ARQ_ESTADO, {});
  return { pendentes: await pendentes(), ultima: e.ultima || null, destino: modoGitHub() ? 'github' : 'local' };
}

export async function descartar() {
  await rm(RASCUNHO, { recursive: true, force: true });
}

export async function publicar(autor) {
  const pend = await pendentes();
  if (!pend.length) throw new Erro(400, 'Não há alterações para publicar.');
  const msg = `Painel: alterações de conteúdo por ${autor.usuario}`;
  const gh = modoGitHub() ? github() : null;
  // base: versão mais nova no GitHub (pode ter mudado depois que este servidor subiu) ou a pasta local
  const base = async rel => gh ? (await gh.lerArquivo(rel)) ?? await readFile(P(rel), 'utf8') : readFile(P(rel), 'utf8');

  const arquivos = {};
  if (pend.includes(SITE)) {
    const site = await lerConteudo();
    arquivos[SITE] = JSON.stringify(site, null, 2) + '\n';
    arquivos['conteudo.js'] = conteudoJs(site);
  }
  for (const img of pend.filter(rel => rel.startsWith('img/'))) arquivos[img] = await readFile(rasc(img));   // binário
  if (pend.includes(AJUSTES)) {
    const aj = await lerFonte(AJUSTES);
    const ger = gerarInstagram(JSON.parse(await base('instagram/posts.json')), aj, JSON.parse(await base('instagram/categorias.json')));
    arquivos[AJUSTES] = JSON.stringify(aj, null, 2) + '\n';
    arquivos['instagram/posts.json'] = ger.posts;
    arquivos['instagram.js'] = ger.js;
  }

  if (gh) await gh.commit(arquivos, msg);
  // grava também na pasta do site: a pré-visualização fica certa até a próxima instalação
  for (const [rel, conteudo] of Object.entries(arquivos)) { await mkdir(path.dirname(P(rel)), { recursive: true }); await writeFile(P(rel), conteudo); }
  let aviso = null;
  if (!gh) { try { await commitLocal(Object.keys(arquivos), msg); } catch (e) { aviso = `Arquivos gravados, mas o commit falhou (${e.message}). Faça o commit pelo GitHub Desktop.`; } }

  await descartar();
  const ultima = { em: new Date().toISOString(), por: autor.usuario, arquivos: Object.keys(arquivos), como: gh ? 'github' : 'local' };
  await gravarJson(ARQ_ESTADO, { ultima });
  return { ultima, aviso };
}

function github() {
  const { GITHUB_TOKEN: token, GITHUB_REPO: repo, GITHUB_BRANCH: branch = 'main', GITHUB_API: raiz = 'https://api.github.com' } = process.env;
  const api = async (metodo, caminho, corpo, accept = 'application/vnd.github+json') => {
    const r = await fetch(`${raiz}/repos/${repo}/${caminho}`, {
      method: metodo, body: corpo && JSON.stringify(corpo),
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'roloff-painel', ...(corpo ? { 'Content-Type': 'application/json' } : {}) }
    });
    if (r.status === 404 && metodo === 'GET' && caminho.startsWith('contents/')) return null;
    const t = await r.text();
    if (!r.ok) { let m = t; try { m = JSON.parse(t).message; } catch {} throw new Erro(502, `GitHub respondeu ${r.status}: ${m || 'erro'}`); }
    return accept.endsWith('raw+json') ? t : JSON.parse(t || '{}');
  };
  return {
    lerArquivo: rel => api('GET', `contents/${rel.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, null, 'application/vnd.github.raw+json'),
    async commit(arquivos, msg) {
      const ref = await api('GET', `git/ref/heads/${branch}`);
      const atual = await api('GET', `git/commits/${ref.object.sha}`);
      const tree = [];
      for (const [rel, conteudo] of Object.entries(arquivos)) {
        const blob = await api('POST', 'git/blobs', { content: (Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo, 'utf8')).toString('base64'), encoding: 'base64' });
        tree.push({ path: rel, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const arvore = await api('POST', 'git/trees', { base_tree: atual.tree.sha, tree });
      const commit = await api('POST', 'git/commits', { message: msg, tree: arvore.sha, parents: [ref.object.sha] });
      await api('PATCH', `git/refs/heads/${branch}`, { sha: commit.sha });   // falha se outro commit entrou no meio (sem force)
    }
  };
}

function commitLocal(arquivos, msg) {
  const git = process.env.GIT_BIN || 'git';
  const rodar = args => new Promise((ok, falha) => execFile(git, args, { cwd: RAIZ }, (e, out, err) => e ? falha(new Error((err || e.message).trim())) : ok(out)));
  return rodar(['add', '--', ...arquivos]).then(() => rodar(['commit', '-m', msg, '--', ...arquivos]));
}
