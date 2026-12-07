#!/usr/bin/env node
/*
  Painel de administração da Roloff Móveis.

    npm run admin                         → http://localhost:5180
    npm run admin:promover -- <usuario>   → transforma um usuário já cadastrado em Administrador

  Configuração em admin/.env (veja admin/.env.example). Nada de senha ou token no código.

  Níveis (cada um tem tudo do anterior):
    usuario  vê o painel (somente leitura) e troca a própria senha
    lider    aprova, rejeita e categoriza produtos vindos do Instagram
    gerente  edita contato, quem somos e linhas, e publica no site
    admin    gerencia usuários (nível, senha, ativar/desativar) e vê o log
*/
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as A from './auth.mjs';
import * as C from './conteudo.mjs';
import * as I from './imagens.mjs';
import { RAIZ } from '../ferramentas/instagram-publicar.mjs';

const PASTA = path.dirname(fileURLToPath(import.meta.url));
const PORTA = Number(process.env.PORT || process.env.ADMIN_PORT || 5180);   // PORT é definido pelo servidor online
const SEGURO = process.env.ADMIN_COOKIE_INSEGURO !== '1';   // cookie Secure (aceito em localhost e obrigatório em produção com https)
const COOKIE = 'roloff_sessao';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

/* ---------- linha de comando ---------- */
if (process.argv[2] === 'promover') {
  const nome = process.argv[3];
  if (!nome) { console.error('Uso: npm run admin:promover -- <usuario>'); process.exit(1); }
  A.promoverAdmin(nome).then(() => console.log(`"${nome}" agora é Administrador.`)).catch(e => { console.error(e.message); process.exit(1); });
} else iniciar();

/* ---------- utilidades HTTP ---------- */
const json = (res, status, dados, extra = {}) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }); res.end(JSON.stringify(dados)); };
const lerCookie = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]))[COOKIE];
const cookie = (valor, maxAge) => `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${SEGURO ? '; Secure' : ''}`;
// Atrás do proxy do servidor online (TRUST_PROXY=1), o IP real vem no X-Forwarded-For
const ip = req => (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';

async function corpo(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new A.Erro(415, 'Envie JSON.');
  let tam = 0; const partes = [];
  for await (const p of req) { tam += p.length; if (tam > 200_000) throw new A.Erro(413, 'Conteúdo grande demais.'); partes.push(p); }
  try { return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}'); } catch { throw new A.Erro(400, 'JSON inválido.'); }
}

async function lerBruto(req, max) {
  let tam = 0; const partes = [];
  for await (const p of req) { tam += p.length; if (tam > max) throw new A.Erro(413, `Arquivo grande demais (máximo ${Math.round(max / 1048576)} MB).`); partes.push(p); }
  return Buffer.concat(partes);
}

// Proteção contra envio de formulário por outro site (além do SameSite=Strict)
function mesmaOrigem(req) {
  const o = req.headers.origin;
  return !o || o === `http://${req.headers.host}` || o === `https://${req.headers.host}`;
}

async function estatico(res, raiz, rel) {
  const f = path.join(raiz, path.normalize(rel));
  if (!f.startsWith(raiz + path.sep) && f !== raiz) return json(res, 403, { erro: 'Proibido.' });
  try {
    const dados = await readFile(f);
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(dados);
  } catch { res.writeHead(404); res.end('404'); }
}

/* ---------- rotas da API ---------- */
// [método, caminho (regex), nível mínimo ou null para público, função]
const ROTAS = [
  ['POST', /^\/api\/login$/, null, async ({ req, res, b }) => {
    const u = await A.entrar(b.usuario, b.senha, ip(req));
    json(res, 200, { usuario: A.publico(u) }, { 'Set-Cookie': cookie(A.criarSessao(u), 8 * 3600) });
  }],
  ['POST', /^\/api\/cadastro$/, null, async ({ req, res, b }) => {
    if (b.senha !== b.confirmacao) throw new A.Erro(400, 'As senhas não conferem.');
    const u = await A.criarUsuario(b.usuario, b.senha);   // sempre entra como "usuario" — o nível do formulário é ignorado
    await A.registrar(u, u, 'cadastro', `ip ${ip(req)}`);
    json(res, 201, { usuario: A.publico(u) }, { 'Set-Cookie': cookie(A.criarSessao(u), 8 * 3600) });
  }],
  ['POST', /^\/api\/logout$/, null, async ({ req, res }) => { A.encerrarSessao(lerCookie(req)); json(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) }); }],
  ['GET', /^\/api\/eu$/, 'usuario', async ({ res, u }) => json(res, 200, { usuario: A.publico(u), niveis: A.NOME_NIVEL })],
  ['POST', /^\/api\/senha$/, 'usuario', async ({ req, res, u, b }) => {
    if (b.nova !== b.confirmacao) throw new A.Erro(400, 'As senhas novas não conferem.');
    await A.trocarPropriaSenha(u, b.atual, b.nova, lerCookie(req));
    await A.registrar(u, u, 'trocar-senha', '');
    json(res, 200, { usuario: A.publico(u) });
  }],

  ['GET', /^\/api\/conteudo$/, 'usuario', async ({ res }) => json(res, 200, { site: await C.lerConteudo(), catalogo: await C.lerCatalogo(), publicacao: await C.lerPublicacao() })],
  ['PUT', /^\/api\/conteudo\/contato$/, 'gerente', async ({ res, u, b }) => { const s = await C.salvarConteudo('contato', C.validarContato(b)); await A.registrar(u, { nome: 'contato' }, 'editar', 'contato'); json(res, 200, { site: s }); }],
  ['PUT', /^\/api\/conteudo\/quem-somos$/, 'gerente', async ({ res, u, b }) => { const s = await C.salvarConteudo('quemSomos', C.validarQuemSomos(b)); await A.registrar(u, { nome: 'quem somos' }, 'editar', 'quem somos'); json(res, 200, { site: s }); }],
  ['PUT', /^\/api\/conteudo\/linhas$/, 'gerente', async ({ res, u, b }) => { const s = await C.salvarConteudo(null, { linhas: await C.validarLinhas(b.linhas), ambientes: C.validarAmbientes(b.ambientes) }); await A.registrar(u, { nome: 'linhas' }, 'editar', 'linhas'); json(res, 200, { site: s }); }],

  ['PUT', /^\/api\/conteudo\/banner$/, 'gerente', async ({ res, u, b }) => { const s = await C.salvarConteudo('banner', C.validarBanner(b.banner)); await A.registrar(u, { nome: 'banner' }, 'editar', 'banner'); json(res, 200, { site: s }); }],
  // foto nova: corpo é a imagem (não JSON); é tratada e fica no rascunho
  ['POST', /^\/api\/banner\/foto$/, 'gerente', async ({ req, res, u }) => {
    const ct = req.headers['content-type'] || '';
    if (!/^image\//.test(ct)) throw new A.Erro(415, 'Envie uma imagem.');
    const buf = await lerBruto(req, 20 * 1024 * 1024);
    const r = await I.tratarFotoBanner(buf);
    await C.salvarFotoRascunho(r.arquivo, r.dados);
    await A.registrar(u, { nome: 'banner' }, 'enviar-foto', `${r.arquivo} (${r.w}×${r.h})`);
    json(res, 201, { img: r.arquivo, foco: r.foco, w: r.w, h: r.h, aviso: r.aviso });
  }, { bruto: true }],
  ['POST', /^\/api\/banner\/foco$/, 'gerente', async ({ res, b }) => {
    const img = String(b.img || '');
    if (!/^img\/(hero|catalogo)\/[\w\-\/]+\.jpg$/.test(img) || img.includes('..')) throw new A.Erro(400, 'Foto inválida.');
    json(res, 200, { foco: await I.sugerirFoco(C.arquivoAtual(img)) });
  }],

  ['GET', /^\/api\/produtos$/, 'usuario', async ({ res }) => json(res, 200, await C.listarProdutos())],
  ['POST', /^\/api\/produtos\/([\w-]+)$/, 'lider', async ({ res, u, b, m }) => {
    const item = await C.decidirProduto(m[1], b);
    await A.registrar(u, { nome: `post ${m[1]}` }, `produto-${b.acao}`, [b.aba && `aba ${b.aba}`, b.vinculo && `vínculo ${b.vinculo}`, b.nome && `nome "${b.nome}"`].filter(Boolean).join(', '));
    json(res, 200, { item });
  }],

  ['GET', /^\/api\/publicacao$/, 'usuario', async ({ res }) => json(res, 200, await C.lerPublicacao())],
  ['POST', /^\/api\/publicar$/, 'gerente', async ({ res, u }) => { const r = await C.publicar(u); await A.registrar(u, { nome: 'site' }, 'publicar', `${r.ultima.arquivos.length} arquivos via ${r.ultima.como}${r.aviso ? ' (commit local falhou)' : ''}`); json(res, 200, r); }],
  ['POST', /^\/api\/descartar$/, 'gerente', async ({ res, u }) => { await C.descartar(); await A.registrar(u, { nome: 'site' }, 'descartar', 'alterações não publicadas'); json(res, 200, { ok: true }); }],

  ['GET', /^\/api\/usuarios$/, 'admin', async ({ res }) => json(res, 200, { usuarios: await A.listarUsuarios() })],
  ['POST', /^\/api\/usuarios\/([\w-]+)$/, 'admin', async ({ res, u, b, m }) => {
    const { nivel, ativo, senha, trocarSenha } = b;
    json(res, 200, { usuario: await A.alterarUsuario(u, m[1], { nivel, ativo, senha, trocarSenha }) });
  }],
  ['GET', /^\/api\/log$/, 'admin', async ({ res }) => json(res, 200, { log: (await A.lerLog()).slice(0, 300) })]
];

async function api(req, res, caminho) {
  if (req.method !== 'GET' && !mesmaOrigem(req)) throw new A.Erro(403, 'Origem não permitida.');
  const rota = ROTAS.find(([met, re]) => met === req.method && re.test(caminho));
  if (!rota) throw new A.Erro(404, 'Rota não encontrada.');
  const [, re, nivel, fn, opcoes = {}] = rota;
  let u = null;
  if (nivel) {
    u = await A.lerSessao(lerCookie(req));
    if (!u) throw new A.Erro(401, 'Sessão expirada. Entre de novo.');
    const livre = ['/api/eu', '/api/senha', '/api/logout'].includes(caminho);
    if (u.trocarSenha && !livre) throw new A.Erro(403, 'Troque sua senha para continuar.');
    if (!A.temNivel(u, nivel)) throw new A.Erro(403, `Seu nível de acesso não permite esta ação (exige ${A.NOME_NIVEL[nivel]}).`);
  }
  const b = req.method === 'GET' || opcoes.bruto ? {} : await corpo(req);
  await fn({ req, res, u, b, m: caminho.match(re) });
}

async function iniciar() {
  const aviso = await A.garantirAdmin();   // antes de aceitar conexões, para o primeiro login não chegar antes do admin existir
  if (aviso) console.log(aviso);
  http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      if (caminho.startsWith('/api/')) return await api(req, res, caminho);
      if (req.method !== 'GET') throw new A.Erro(405, 'Método não permitido.');
      if (caminho === '/' || caminho === '/admin' || caminho === '/admin/usuarios') return await estatico(res, path.join(PASTA, 'public'), 'index.html');
      // Pré-visualização do site (somente leitura), sem expor dados do painel nem arquivos ocultos
      if (caminho === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
      if (caminho.startsWith('/site/')) {
        const rel = caminho.slice(6) || 'index.html';
        const gerado = await C.previa(rel);   // conteudo.js / instagram.js com os rascunhos ainda não publicados
        if (gerado !== null) { res.writeHead(200, { 'Content-Type': TIPOS['.js'], 'Cache-Control': 'no-store' }); return res.end(gerado); }
        if (rel.split(/[\\/]/).some(s => s.startsWith('.') || ['admin', 'node_modules', 'originais'].includes(s))) throw new A.Erro(404, 'Não encontrado.');
        if (/^img\/hero\/[\w-]+\.jpg$/.test(rel)) {   // foto nova do banner ainda no rascunho
          const f = C.arquivoAtual(rel);
          return await estatico(res, path.dirname(f), path.basename(f));
        }
        return await estatico(res, RAIZ, rel.endsWith('/') ? rel + 'index.html' : rel);
      }
      throw new A.Erro(404, 'Não encontrado.');
    } catch (e) {
      if (!(e instanceof A.Erro)) console.error(e);
      if (!res.headersSent) json(res, e.status || 500, { erro: e instanceof A.Erro ? e.message : 'Erro interno.' });
    }
  }).listen(PORTA, () => console.log(`Painel Roloff em http://localhost:${PORTA}`));
}
