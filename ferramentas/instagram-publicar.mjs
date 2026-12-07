/*
  Regras de aprovação e geração do instagram.js — usado pelo script de sincronização
  (ferramentas/sync-instagram.mjs) e pelo painel de administração (admin/).

  Status de cada post:
    aprovado       vai para o site (aprovado no painel, vinculado a uma peça do site ou com hashtag #roloff… da aba)
    pendente       tem aba sugerida por palavra-chave; espera aprovação
    a-categorizar  sem aba; espera alguém escolher a aba
    ignorado       rejeitado no painel ou com #rolofffora
*/
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const P = (...p) => path.join(RAIZ, ...p);
export const lerJson = async (f, padrao) => existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : padrao;
export const gravarJson = (f, dados) => writeFile(f, JSON.stringify(dados, null, 2) + '\n', 'utf8');

export const STATUS = {
  aprovado: '✅ aprovado',
  pendente: '🔎 pendente',
  'a-categorizar': '❓ sem aba',
  ignorado: '🚫 ignorado'
};

// Decisões manuais (instagram/ajustes.json) → aba, nome, vínculo e status final do post
export function aplicarAjustes(item, ajustes) {
  const c = item.codigo;
  item.aba = ajustes.aba?.[c] || item.abaSugerida;
  item.nomeExibido = ajustes.nome?.[c] || item.nome;
  item.vinculo = ajustes.vincular?.[c] || null;
  const aprovadoAqui = (ajustes.aprovar || []).includes(c);
  const rejeitado = (ajustes.ignorar || []).includes(c);
  item.status = rejeitado ? 'ignorado'
    : aprovadoAqui && (item.aba || item.vinculo) ? 'aprovado'
    : item.ignorarPorHashtag ? 'ignorado'
    : item.vinculo ? 'aprovado'
    : !item.aba ? 'a-categorizar'
    : item.origemAba === 'hashtag' ? 'aprovado'
    : 'pendente';
  return item;
}

// Dados que o site lê (window.INSTAGRAM): só posts aprovados
export function montarSite(todos, config) {
  return {
    atualizado: new Date().toISOString(),
    abas: config.abas.map(({ id, nome, ambiente }) => ({ id, nome, ambiente: ambiente || 'externo' })),
    itens: todos.filter(i => i.status === 'aprovado').map(i => ({
      codigo: i.codigo, link: i.link, data: i.data, tipo: i.tipo, aba: i.aba, vinculo: i.vinculo,
      nome: i.nomeExibido, descricao: i.descricao, destaques: i.destaques, medidas: i.medidas,
      fotos: i.fotos.filter(f => f.arquivo).map(({ arquivo, w, h, video }) => ({ arquivo, w, h, video }))
    }))
  };
}

export const instagramJs = site => `/* Gerado por ferramentas/instagram-publicar.mjs — não edite à mão. */\nwindow.INSTAGRAM = ${JSON.stringify(site)};\n`;
export async function gravarInstagramJs(site) { await writeFile(P('instagram.js'), instagramJs(site), 'utf8'); }

// Versão sem gravar nada: recebe o conteúdo de posts.json, ajustes.json e categorias.json e devolve os arquivos gerados
export function gerarInstagram(estado, ajustes, config) {
  const itens = (estado.itens || []).map(i => aplicarAjustes(structuredClone(i), ajustes));
  return {
    posts: JSON.stringify({ ...estado, itens }, null, 2) + '\n',
    js: instagramJs(montarSite(itens, config)),
    itens
  };
}

// Relê posts.json + ajustes.json, recalcula status e regrava posts.json e instagram.js
export async function reaplicar() {
  const config = await lerJson(P('instagram', 'categorias.json'));
  const ajustes = await lerJson(P('instagram', 'ajustes.json'), {});
  const estado = await lerJson(P('instagram', 'posts.json'), { itens: [] });
  const todos = estado.itens.map(i => aplicarAjustes(i, ajustes));
  await gravarJson(P('instagram', 'posts.json'), { ...estado, itens: todos });
  await gravarInstagramJs(montarSite(todos, config));
  return todos;
}
