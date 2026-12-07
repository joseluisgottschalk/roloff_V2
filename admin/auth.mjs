/*
  Usuários, senhas, sessões e níveis de acesso do painel.
  Senhas: hash argon2id (node:crypto, Node 24.7+) com salt por usuário — nunca em texto puro.
  Dados em admin/dados/ ou em ADMIN_DADOS (fora do Git): usuarios.json e log-admin.json.
*/
import { argon2, randomBytes, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// No servidor online, ADMIN_DADOS aponta para o disco persistente (o resto é apagado a cada nova versão)
export const DADOS = path.resolve(process.env.ADMIN_DADOS || path.join(path.dirname(fileURLToPath(import.meta.url)), 'dados'));
const ARQ_USUARIOS = path.join(DADOS, 'usuarios.json');
const ARQ_LOG = path.join(DADOS, 'log-admin.json');

/* ---------- níveis ---------- */
export const NIVEIS = ['usuario', 'lider', 'gerente', 'admin'];
export const NOME_NIVEL = { usuario: 'Usuário', lider: 'Líder', gerente: 'Gerente', admin: 'Administrador' };
// Única função de checagem de permissão: o nível do usuário é igual ou maior que o exigido?
export const temNivel = (u, nivel) => !!u && NIVEIS.indexOf(u.nivel) >= NIVEIS.indexOf(nivel);

/* ---------- senha ---------- */
const ARGON = { parallelism: 1, tagLength: 32, memory: 19456, passes: 2 };   // parâmetros mínimos recomendados pela OWASP
const argon = (senha, salt, p = ARGON) => new Promise((ok, falha) =>
  argon2('argon2id', { message: Buffer.from(senha, 'utf8'), nonce: salt, ...p }, (e, h) => e ? falha(e) : ok(h)));

export async function hashSenha(senha) {
  const salt = randomBytes(16);
  const h = await argon(senha, salt);
  return `argon2id$m=${ARGON.memory},t=${ARGON.passes},p=${ARGON.parallelism}$${salt.toString('base64')}$${h.toString('base64')}`;
}
export async function conferirSenha(senha, guardado) {
  const [alg, params, salt, hash] = String(guardado || '').split('$');
  if (alg !== 'argon2id' || !salt || !hash) return false;
  const p = Object.fromEntries(params.split(',').map(x => x.split('=')));
  const esperado = Buffer.from(hash, 'base64');
  const h = await argon(senha, Buffer.from(salt, 'base64'), { parallelism: +p.p, tagLength: esperado.length, memory: +p.m, passes: +p.t });
  return h.length === esperado.length && timingSafeEqual(h, esperado);
}
const HASH_FALSO = hashSenha(randomUUID());   // usado quando o usuário não existe, para o tempo de resposta não denunciar isso

export const validarSenha = s => typeof s === 'string' && s.length >= 8 && s.length <= 200 ? null : 'A senha precisa ter pelo menos 8 caracteres.';
export const validarUsuario = u => /^[a-z0-9._-]{3,32}$/.test(u) ? null : 'Usuário: 3 a 32 caracteres, só letras sem acento, números, ponto, hífen ou sublinhado.';

/* ---------- armazenamento ---------- */
let usuarios = null, lidoEm = 0, fila = Promise.resolve();
// Relê o arquivo se ele mudou por fora (ex.: "npm run admin:promover" com o painel rodando)
async function carregar() {
  await fila;
  const mtime = existsSync(ARQ_USUARIOS) ? (await stat(ARQ_USUARIOS)).mtimeMs : 0;
  if (usuarios && mtime <= lidoEm) return usuarios;
  await mkdir(DADOS, { recursive: true });
  const lidos = mtime ? JSON.parse(await readFile(ARQ_USUARIOS, 'utf8')).usuarios : [];
  if (!usuarios) usuarios = lidos;
  else { usuarios.length = 0; usuarios.push(...lidos); }   // mantém a mesma lista (referências de objetos são trocadas)
  lidoEm = mtime;
  return usuarios;
}
const salvar = () => (fila = fila.then(async () => { await writeFile(ARQ_USUARIOS, JSON.stringify({ usuarios }, null, 2), 'utf8'); lidoEm = (await stat(ARQ_USUARIOS)).mtimeMs; }));
export const publico = u => u && ({ id: u.id, usuario: u.usuario, nivel: u.nivel, ativo: u.ativo, trocarSenha: u.trocarSenha, criadoEm: u.criadoEm, ultimoAcesso: u.ultimoAcesso });
export const listarUsuarios = async () => (await carregar()).map(publico);
export const buscarPorId = async id => (await carregar()).find(u => u.id === id) || null;
const qtdAdminsAtivos = () => usuarios.filter(u => u.nivel === 'admin' && u.ativo).length;

export async function criarUsuario(usuario, senha, nivel = 'usuario') {
  await carregar();
  usuario = String(usuario || '').trim().toLowerCase();
  const erro = validarUsuario(usuario) || validarSenha(senha);
  if (erro) throw new Erro(400, erro);
  if (usuarios.some(u => u.usuario === usuario)) throw new Erro(409, 'Este usuário já existe. Escolha outro nome.');
  const u = { id: randomUUID(), usuario, senhaHash: await hashSenha(senha), nivel: NIVEIS.includes(nivel) ? nivel : 'usuario', ativo: true, trocarSenha: false, criadoEm: new Date().toISOString(), ultimoAcesso: null };
  usuarios.push(u); await salvar();
  return u;
}

/* ---------- login com limite de tentativas ---------- */
const falhas = new Map();   // chave usuario|ip → { n, ate }
const MAX_FALHAS = 5, BLOQUEIO_MS = 15 * 60 * 1000;
export async function entrar(usuario, senha, ip) {
  await carregar();
  usuario = String(usuario || '').trim().toLowerCase();
  const chave = `${usuario}|${ip}`, f = falhas.get(chave);
  if (f?.ate > Date.now()) throw new Erro(429, 'Muitas tentativas. Aguarde 15 minutos e tente de novo.');
  const u = usuarios.find(x => x.usuario === usuario);
  const ok = u ? await conferirSenha(String(senha || ''), u.senhaHash) : (await conferirSenha(String(senha || ''), await HASH_FALSO), false);
  if (!ok || !u.ativo) {
    const n = (f && f.ate <= Date.now() && f.ate ? 0 : f?.n || 0) + 1;
    falhas.set(chave, { n, ate: n >= MAX_FALHAS ? Date.now() + BLOQUEIO_MS : 0 });
    throw new Erro(401, 'Usuário ou senha inválidos.');
  }
  falhas.delete(chave);
  u.ultimoAcesso = new Date().toISOString(); await salvar();
  return u;
}

/* ---------- sessões (cookie HttpOnly; expiram após 8h sem uso) ---------- */
const sessoes = new Map();   // token → { id, ultimo }
const INATIVIDADE_MS = 8 * 60 * 60 * 1000;
export function criarSessao(u) { const t = randomBytes(32).toString('base64url'); sessoes.set(t, { id: u.id, ultimo: Date.now() }); return t; }
export async function lerSessao(token) {
  const s = token && sessoes.get(token);
  if (!s) return null;
  if (Date.now() - s.ultimo > INATIVIDADE_MS) { sessoes.delete(token); return null; }
  const u = await buscarPorId(s.id);
  if (!u || !u.ativo) { sessoes.delete(token); return null; }
  s.ultimo = Date.now();
  return u;
}
export const encerrarSessao = t => sessoes.delete(t);
const encerrarSessoesDe = (id, exceto) => { for (const [t, s] of sessoes) if (s.id === id && t !== exceto) sessoes.delete(t); };

/* ---------- senha própria ---------- */
export async function trocarPropriaSenha(u, atual, nova, token) {
  if (!(await conferirSenha(String(atual || ''), u.senhaHash))) throw new Erro(400, 'A senha atual não confere.');
  const erro = validarSenha(nova); if (erro) throw new Erro(400, erro);
  u.senhaHash = await hashSenha(nova); u.trocarSenha = false; await salvar();
  encerrarSessoesDe(u.id, token);
}

/* ---------- painel de usuários (somente admin) ---------- */
export async function alterarUsuario(admin, id, { nivel, ativo, senha, trocarSenha }) {
  const alvo = await buscarPorId(id);
  if (!alvo) throw new Erro(404, 'Usuário não encontrado.');
  const eraAdminAtivo = alvo.nivel === 'admin' && alvo.ativo;
  if (nivel !== undefined) {
    if (!NIVEIS.includes(nivel)) throw new Erro(400, 'Nível inválido.');
    if (eraAdminAtivo && nivel !== 'admin' && qtdAdminsAtivos() <= 1) throw new Erro(400, 'Não é possível rebaixar o último administrador.');
    if (nivel !== alvo.nivel) { await registrar(admin, alvo, 'nivel', `${alvo.nivel} → ${nivel}`); alvo.nivel = nivel; }
  }
  if (ativo !== undefined) {
    if (eraAdminAtivo && !ativo && qtdAdminsAtivos() <= 1) throw new Erro(400, 'Não é possível desativar o último administrador.');
    if (!!ativo !== alvo.ativo) { await registrar(admin, alvo, ativo ? 'ativar' : 'desativar', ''); alvo.ativo = !!ativo; if (!ativo) encerrarSessoesDe(alvo.id); }
  }
  if (senha !== undefined) {
    const erro = validarSenha(senha); if (erro) throw new Erro(400, erro);
    alvo.senhaHash = await hashSenha(senha); alvo.trocarSenha = trocarSenha !== false;
    encerrarSessoesDe(alvo.id);
    await registrar(admin, alvo, 'redefinir-senha', alvo.trocarSenha ? 'com troca no próximo login' : '');
  }
  await salvar();
  return publico(alvo);
}

/* ---------- log de ações ---------- */
export async function registrar(autor, alvo, acao, detalhe) {
  await mkdir(DADOS, { recursive: true });
  const log = existsSync(ARQ_LOG) ? JSON.parse(await readFile(ARQ_LOG, 'utf8')) : [];
  log.push({ id: randomUUID(), autorId: autor?.id || null, autor: autor?.usuario || 'sistema', alvoId: alvo?.id || null, alvo: alvo?.usuario || alvo?.nome || null, acao, detalhe, criadoEm: new Date().toISOString() });
  await writeFile(ARQ_LOG, JSON.stringify(log.slice(-2000), null, 2), 'utf8');
}
export const lerLog = async () => existsSync(ARQ_LOG) ? JSON.parse(await readFile(ARQ_LOG, 'utf8')).reverse() : [];

/* ---------- primeiro administrador ---------- */
// Se não houver nenhum admin e ADMIN_USER/ADMIN_PASSWORD estiverem definidos, cria (ou promove) esse usuário.
export async function garantirAdmin() {
  await carregar();
  if (usuarios.some(u => u.nivel === 'admin')) return null;
  const { ADMIN_USER: nome, ADMIN_PASSWORD: senha } = process.env;
  if (!nome || !senha) return 'Nenhum administrador cadastrado. Defina ADMIN_USER e ADMIN_PASSWORD em admin/.env ou rode: npm run admin:promover -- <usuario>';
  const existente = usuarios.find(u => u.usuario === nome.toLowerCase());
  if (existente) { existente.nivel = 'admin'; await salvar(); }
  else await criarUsuario(nome, senha, 'admin');
  await registrar(null, { usuario: nome.toLowerCase() }, 'bootstrap-admin', 'criado a partir de ADMIN_USER');
  return `Administrador "${nome.toLowerCase()}" criado a partir de ADMIN_USER.`;
}
export async function promoverAdmin(nome) {
  await carregar();
  const u = usuarios.find(x => x.usuario === String(nome).toLowerCase());
  if (!u) throw new Error(`Usuário "${nome}" não existe. Cadastre-o primeiro pela tela de cadastro.`);
  u.nivel = 'admin'; u.ativo = true; await salvar();
  await registrar(null, u, 'promover-admin', 'pela linha de comando');
  await fila;
}

export class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }
