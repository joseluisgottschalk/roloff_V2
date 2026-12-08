#!/usr/bin/env node
/*
  Token do Instagram (login do Facebook, "EAA..."): troca por um de 60 dias e mostra a validade.

  Uso (dentro da pasta roloff):
    npm run instagram:token            troca o IG_TOKEN do instagram/.env por um de 60 dias e grava no mesmo arquivo
    npm run instagram:token -- --status  só mostra até quando o token atual vale

  Precisa no instagram/.env (fora do git):
    IG_TOKEN=...            token atual (curto, do Graph API Explorer, ou um de 60 dias ainda válido)
    META_APP_SECRET=...     Chave secreta do app (Meta for Developers → Configurações do app → Básico)
    META_APP_ID=...         opcional; padrão é o app Roloff Site

  Nunca mostra o token nem a chave secreta.
*/
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ENV = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'instagram', '.env');
const API = 'https://graph.facebook.com/v21.0';
const appId = (process.env.META_APP_ID || '2038557403504556').trim();
const segredo = (process.env.META_APP_SECRET || '').trim();
const token = (process.env.IG_TOKEN || '').trim();
const soStatus = process.argv.includes('--status');

const esconder = s => [token, segredo].filter(Boolean).reduce((t, x) => t.split(x).join('***'), String(s));
const falhar = m => { console.error('✘ ' + esconder(m)); process.exit(1); };

if (!token) falhar('Sem IG_TOKEN no instagram/.env.');
if (!token.startsWith('EAA')) falhar('Este comando é para token do Facebook (começa com EAA).');
if (!segredo) falhar('Falta META_APP_SECRET no instagram/.env (Meta for Developers → Configurações do app → Básico → Chave secreta do app).');

async function get(caminho, params) {
  const r = await fetch(`${API}/${caminho}?${new URLSearchParams(params)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`API respondeu ${r.status}: ${j.error?.message || 'erro desconhecido'}`);
  return j;
}

async function validade(t) {
  const { data: d } = await get('debug_token', { input_token: t, access_token: `${appId}|${segredo}` });
  if (!d?.is_valid) throw new Error('O token não é válido (venceu ou foi revogado). Gere outro no Graph API Explorer.');
  return { vence: d.expires_at ? new Date(d.expires_at * 1000) : null, acesso: d.data_access_expires_at ? new Date(d.data_access_expires_at * 1000) : null, escopos: d.scopes || [] };
}

const fmt = d => d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'nunca';
const dias = d => d ? Math.floor((d - Date.now()) / 864e5) : Infinity;

try {
  const atual = await validade(token);
  console.log(`Token atual: vence ${fmt(atual.vence)} (${dias(atual.vence)} dias) · acesso aos dados até ${fmt(atual.acesso)}`);
  console.log(`Permissões: ${atual.escopos.join(', ')}`);
  if (soStatus) process.exit(dias(atual.vence) < 10 ? 2 : 0);

  const novo = await get('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: appId, client_secret: segredo, fb_exchange_token: token });
  if (!novo.access_token) throw new Error('A Meta não devolveu um token novo.');
  const v = await validade(novo.access_token);

  const linhas = (await readFile(ENV, 'utf8')).split(/\r?\n/);
  const i = linhas.findIndex(l => l.startsWith('IG_TOKEN='));
  if (i < 0) throw new Error('Não achei a linha IG_TOKEN= no instagram/.env.');
  linhas[i] = `IG_TOKEN=${novo.access_token}`;
  await writeFile(ENV, linhas.join('\n'), 'utf8');

  console.log(`✔ Token ${novo.access_token === token ? 'confirmado' : 'novo'} gravado no instagram/.env: vence ${fmt(v.vence)} (${dias(v.vence)} dias).`);
} catch (e) {
  falhar(e.message);
}
