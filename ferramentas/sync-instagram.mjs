#!/usr/bin/env node
/*
  Sincroniza o Instagram da Roloff com o catálogo do site (Fase 1 do plano em docs/automacao-instagram.md).

  Uso (dentro da pasta roloff):
    node ferramentas/sync-instagram.mjs --arquivo instagram/exemplo-api.json   amostra local, sem API
    IG_TOKEN=... node ferramentas/sync-instagram.mjs                           API real (token só por variável de ambiente)

  Opções:
    --arquivo <json>   lê uma resposta salva da API em vez de chamar a API
    --limite <n>       no máximo n posts (padrão 500)
    --desde <data>     só posts a partir de AAAA-MM-DD
    --reprocessar      relê as legendas dos posts já importados (decisões em instagram/ajustes.json são mantidas)
    --sem-fotos        não baixa imagens

  Gera:
    instagram/posts.json     todos os posts importados (fonte da verdade, entra no Pull Request)
    instagram.js             dados para o site (window.INSTAGRAM), sem posts ignorados
    instagram/relatorio.md   resumo da execução (vira o texto do Pull Request na Fase 3)
    img/instagram/           fotos (+ thumb/). Com o pacote "sharp" instalado, redimensiona; sem ele, salva como veio.
*/
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerLegenda, classificar, codigoDoPost } from './instagram-legenda.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...p) => path.join(RAIZ, ...p);
const CAMPOS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}';
const TAM_GRANDE = 1600, TAM_MINI = 800;

/* ---------- argumentos ---------- */
function lerArgs(argv) {
  const a = { limite: 500, reprocessar: false, semFotos: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === '--arquivo') a.arquivo = argv[++i];
    else if (v === '--limite') a.limite = Number(argv[++i]);
    else if (v === '--desde') a.desde = argv[++i];
    else if (v === '--reprocessar') a.reprocessar = true;
    else if (v === '--sem-fotos') a.semFotos = true;
    else if (v === '--ajuda' || v === '-h') a.ajuda = true;
    else throw new Error(`Opção desconhecida: ${v}`);
  }
  return a;
}

const lerJson = async (f, padrao) => existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : padrao;
const gravarJson = (f, dados) => writeFile(f, JSON.stringify(dados, null, 2) + '\n', 'utf8');

/* ---------- fonte dos posts ---------- */
async function buscarNaApi(token, { limite, desde }) {
  let url = `https://graph.instagram.com/me/media?fields=${encodeURIComponent(CAMPOS)}&limit=50&access_token=${encodeURIComponent(token)}`;
  const posts = [];
  while (url && posts.length < limite) {
    const r = await fetch(url);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(`API do Instagram respondeu ${r.status}: ${j.error?.message || 'erro desconhecido'}`);
    for (const m of j.data || []) {
      if (desde && m.timestamp < desde) return posts;
      posts.push(m);
      if (posts.length >= limite) break;
    }
    url = j.paging?.next;
  }
  return posts;
}

async function buscarNoArquivo(arquivo, { limite, desde }) {
  const j = JSON.parse(await readFile(path.resolve(arquivo), 'utf8'));
  return (j.data || []).filter(m => !desde || m.timestamp >= desde).slice(0, limite);
}

/* ---------- fotos ---------- */
function fotosDoPost(m) {
  const fotoDe = x => x.media_type === 'VIDEO' ? { url: x.thumbnail_url || null, video: true } : { url: x.media_url || null, video: false };
  if (m.media_type === 'CAROUSEL_ALBUM' && m.children?.data?.length) return m.children.data.map(fotoDe);
  return [fotoDe(m)];
}

// Largura/altura de um JPEG lendo o cabeçalho (para quando o sharp não está instalado)
function tamanhoJpeg(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marca = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  return null;
}

let sharp = null;
async function carregarSharp() {
  try { sharp = (await import('sharp')).default; } catch { sharp = null; }
}

async function salvarFoto(url, nome) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download falhou (${r.status})`);
  const buf = Buffer.from(await r.arrayBuffer());
  const grande = P('img', 'instagram', `${nome}.jpg`), mini = P('img', 'instagram', 'thumb', `${nome}.jpg`);
  if (sharp) {
    const g = await sharp(buf).rotate().resize(TAM_GRANDE, TAM_GRANDE, { fit: 'inside', withoutEnlargement: true })
      .modulate({ saturation: 1.05 }).sharpen({ sigma: 0.6 }).jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    await writeFile(grande, g.data);
    await sharp(g.data).resize(TAM_MINI, TAM_MINI, { fit: 'inside' }).jpeg({ quality: 80, mozjpeg: true }).toFile(mini);
    return { w: g.info.width, h: g.info.height };
  }
  await writeFile(grande, buf);
  await writeFile(mini, buf);
  return tamanhoJpeg(buf) || { w: null, h: null };
}

/* ---------- montagem do item ---------- */
function montarItem(m, config) {
  const codigo = codigoDoPost(m.permalink) || m.id;
  const info = lerLegenda(m.caption);
  const primeira = (m.caption || '').split(/\r?\n/).find(l => l.trim()) || '';
  const cls = classificar(info, config, primeira);
  return {
    codigo,
    idApi: m.id,
    link: m.permalink,
    data: m.timestamp,
    tipo: m.media_type,
    nome: info.nome || 'Peça sem nome',
    descricao: info.descricao,
    destaques: info.destaques,
    medidas: info.medidas.map(({ rotulo, valor }) => ({ rotulo, valor })),
    hashtags: info.hashtags,
    abaSugerida: cls.aba,
    origemAba: cls.origem,
    palavraChave: cls.palavra || null,
    ignorarPorHashtag: !!cls.ignorar,
    legenda: m.caption || '',
    fotos: fotosDoPost(m).map((f, i) => ({ arquivo: null, video: f.video, _url: f.url, ordem: i + 1 }))
  };
}

// Decisões manuais (instagram/ajustes.json) e status final — aplicado em toda execução
function aplicarAjustes(item, ajustes) {
  const c = item.codigo;
  item.aba = ajustes.aba?.[c] || item.abaSugerida;
  item.nomeExibido = ajustes.nome?.[c] || item.nome;
  item.vinculo = ajustes.vincular?.[c] || null;
  const ignorado = (ajustes.ignorar || []).includes(c) || item.ignorarPorHashtag;
  item.status = ignorado ? 'ignorado'
    : ajustes.aba?.[c] ? 'ok'
    : item.vinculo ? 'ok'
    : !item.aba ? 'a-categorizar'
    : item.origemAba === 'palavra' ? 'conferir'
    : 'ok';
  return item;
}

/* ---------- relatório ---------- */
function relatorio({ novos, todos, config, fonte, fotosBaixadas, fotosPendentes, erros }) {
  const nomeAba = id => config.abas.find(a => a.id === id)?.nome || id || '—';
  const linha = i => `| [${i.codigo}](${i.link}) | ${i.nomeExibido} | ${i.vinculo ? `↪ ${i.vinculo}` : nomeAba(i.aba)} | ${{ ok: '✅', conferir: '🔎 conferir', 'a-categorizar': '❓ sem aba', ignorado: '🚫 ignorado' }[i.status]} | ${i.origemAba === 'palavra' ? `palavra "${i.palavraChave}"` : i.origemAba || ''} |`;
  const porStatus = s => todos.filter(i => i.status === s);
  const out = [];
  out.push(`# Instagram → site: ${novos.length} ${novos.length === 1 ? 'post novo' : 'posts novos'}`, '');
  out.push(`Fonte: ${fonte} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, '');
  out.push(`- No catálogo: **${todos.filter(i => i.status !== 'ignorado').length}** posts (${porStatus('ok').length} ok, ${porStatus('conferir').length} a conferir, ${porStatus('a-categorizar').length} sem aba)`);
  out.push(`- Ignorados: ${porStatus('ignorado').length}`);
  out.push(`- Fotos: ${fotosBaixadas} baixadas${fotosPendentes ? `, **${fotosPendentes} sem foto** (link vazio ou expirado)` : ''}${fotosBaixadas && !sharp ? ' · sem o pacote sharp: fotos salvas sem redimensionar' : ''}`, '');
  if (novos.length) {
    out.push('## Posts novos', '', '| Post | Peça | Aba | Situação | Como a aba foi escolhida |', '|---|---|---|---|---|', ...novos.map(linha), '');
  }
  const conferir = porStatus('conferir'), semAba = porStatus('a-categorizar');
  if (conferir.length || semAba.length) {
    out.push('## O que revisar antes do merge', '');
    if (conferir.length) out.push(`- **🔎 A conferir (${conferir.length})** — a aba veio de palavra-chave. Se estiver certa, nada a fazer. Se não, corrija em \`instagram/ajustes.json\` → \`"aba": { "CODIGO": "id-da-aba" }\`.`);
    if (semAba.length) out.push(`- **❓ Sem aba (${semAba.length})** — não aparecem no site até ganharem aba: ${semAba.map(i => `[${i.nomeExibido}](${i.link})`).join(', ')}. Defina em \`"aba"\` ou mande para \`"ignorar"\`.`);
    out.push('- Peça que já está no site? Use `"vincular": { "CODIGO": "id-da-foto" }` para não duplicar.', '');
  }
  if (erros.length) out.push('## Avisos', '', ...erros.map(e => `- ${e}`), '');
  out.push('<details><summary>Abas disponíveis</summary>', '', ...config.abas.map(a => `- \`${a.id}\` — ${a.nome} (hashtag ${a.hashtags.join(', ')})`), '', '</details>', '');
  return out.join('\n');
}

/* ---------- principal ---------- */
async function main() {
  const args = lerArgs(process.argv.slice(2));
  if (args.ajuda) { console.log((await readFile(fileURLToPath(import.meta.url), 'utf8')).split('*/')[0]); return; }

  const config = await lerJson(P('instagram', 'categorias.json'));
  const ajustes = await lerJson(P('instagram', 'ajustes.json'), {});
  const estado = await lerJson(P('instagram', 'posts.json'), { itens: [] });
  const token = process.env.IG_TOKEN;

  let fonte, posts;
  if (args.arquivo) { fonte = `arquivo ${args.arquivo}`; posts = await buscarNoArquivo(args.arquivo, args); }
  else if (token) { fonte = 'API do Instagram'; posts = await buscarNaApi(token, args); }
  else throw new Error('Sem fonte de posts. Defina a variável IG_TOKEN ou use --arquivo instagram/exemplo-api.json');

  const anteriores = new Map(estado.itens.map(i => [i.codigo, i]));
  const novos = [], erros = [];
  for (const m of posts) {
    const codigo = codigoDoPost(m.permalink) || m.id;
    const antigo = anteriores.get(codigo);
    if (antigo && !args.reprocessar) {
      // post já importado: só tenta de novo as fotos que ainda não foram baixadas (links do Instagram expiram)
      const atuais = fotosDoPost(m);
      antigo.fotos.forEach((f, i) => { if (!f.arquivo && atuais[i]?.url) f._url = atuais[i].url; });
      continue;
    }
    const item = montarItem(m, config);
    if (antigo) item.fotos = item.fotos.map((f, i) => antigo.fotos?.[i]?.arquivo ? { ...antigo.fotos[i], _url: f._url } : f);
    if (!antigo) novos.push(item);
    anteriores.set(codigo, item);
  }

  let fotosBaixadas = 0;
  if (!args.semFotos) {
    await carregarSharp();
    await mkdir(P('img', 'instagram', 'thumb'), { recursive: true });
    for (const item of anteriores.values()) {
      if (aplicarAjustes(item, ajustes).status === 'ignorado') continue;   // não baixa fotos de post ignorado
      for (const f of item.fotos) {
        if (f.arquivo || !f._url) continue;
        const nome = `${item.codigo}-${f.ordem}`;
        try { Object.assign(f, await salvarFoto(f._url, nome), { arquivo: `${nome}.jpg` }); fotosBaixadas++; }
        catch (e) { erros.push(`${item.codigo} foto ${f.ordem}: ${e.message}`); }
      }
    }
  }
  const todos = [...anteriores.values()].map(i => { i.fotos.forEach(f => delete f._url); return aplicarAjustes(i, ajustes); })
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));
  const fotosPendentes = todos.filter(i => i.status !== 'ignorado').reduce((n, i) => n + i.fotos.filter(f => !f.arquivo).length, 0);

  await gravarJson(P('instagram', 'posts.json'), { atualizado: new Date().toISOString(), itens: todos });

  const site = {
    atualizado: new Date().toISOString(),
    abas: config.abas.map(({ id, nome }) => ({ id, nome })),
    itens: todos.filter(i => i.status !== 'ignorado' && (i.aba || i.vinculo)).map(i => ({
      codigo: i.codigo, link: i.link, data: i.data, tipo: i.tipo, aba: i.aba, vinculo: i.vinculo,
      nome: i.nomeExibido, descricao: i.descricao, destaques: i.destaques, medidas: i.medidas,
      fotos: i.fotos.filter(f => f.arquivo).map(({ arquivo, w, h, video }) => ({ arquivo, w, h, video }))
    }))
  };
  await writeFile(P('instagram.js'), `/* Gerado por ferramentas/sync-instagram.mjs — não edite à mão. */\nwindow.INSTAGRAM = ${JSON.stringify(site)};\n`, 'utf8');

  const rel = relatorio({ novos, todos, config, fonte, fotosBaixadas, fotosPendentes, erros });
  await writeFile(P('instagram', 'relatorio.md'), rel, 'utf8');
  console.log(rel);
}

main().catch(e => { console.error(`Erro: ${e.message}`); process.exitCode = 1; });
