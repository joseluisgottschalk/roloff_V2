#!/usr/bin/env node
/*
  Fase 0 — prova da API do Instagram (só leitura).

  Confere, com o token real, se a API entrega o que a sincronização precisa:
  conta, posts, legendas e, principalmente, o link das imagens (media_url).
  Não grava nada no repositório e nunca mostra o token.

  Uso (dentro da pasta roloff):
    1. Crie instagram/.env (fica fora do git) com a linha:  IG_TOKEN=cole_aqui_o_token
    2. npm run instagram:prova
*/

const token = (process.env.IG_TOKEN || '').trim();

if (!token) {
  console.error('Sem token. Crie o arquivo instagram/.env com a linha IG_TOKEN=... e rode de novo.');
  process.exit(1);
}

// Token "IG..." = login do Instagram (graph.instagram.com, conta = me).
// Token "EAA..." = login unificado/Facebook (graph.facebook.com, conta = IG_USER_ID ou achada pelas Páginas).
const loginInstagram = token.startsWith('IG');
const API = loginInstagram ? 'https://graph.instagram.com' : 'https://graph.facebook.com/v21.0';

const esconder = s => String(s).split(token).join('***');

async function api(caminho, campos) {
  const url = `${API}/${caminho}?fields=${encodeURIComponent(campos)}&access_token=${encodeURIComponent(token)}`;
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error || {};
    throw new Error(esconder(`API respondeu ${r.status}: ${e.message || 'erro desconhecido'}${e.code ? ` (código ${e.code}${e.error_subcode ? '/' + e.error_subcode : ''})` : ''}`));
  }
  return j;
}

const ok = (b, t) => console.log(`${b ? '✔' : '✘'} ${t}`);
let falhas = 0;
const conferir = (b, t) => { ok(b, t); if (!b) falhas++; };

try {
  let conta = 'me';
  if (!loginInstagram) {
    conta = (process.env.IG_USER_ID || '').trim();
    if (!conta) {
      const paginas = await api('me/accounts', 'name,instagram_business_account{id,username}');
      const ig = (paginas.data || []).map(p => p.instagram_business_account).find(Boolean);
      if (!ig) throw new Error('O token não enxerga nenhuma conta do Instagram ligada a uma Página. Ponha IG_USER_ID=... no instagram/.env.');
      conta = ig.id;
    }
  }
  const eu = await api(conta, loginInstagram ? 'user_id,username,account_type,media_count' : 'id,username,media_count');
  if (!loginInstagram) eu.account_type = 'BUSINESS'; // pela API do Facebook só existem contas profissionais
  console.log(`\nConta: @${eu.username} · tipo ${eu.account_type || '?'} · ${eu.media_count ?? '?'} posts · via ${loginInstagram ? 'login do Instagram' : 'login unificado'}\n`);
  conferir(['BUSINESS', 'MEDIA_CREATOR'].includes(eu.account_type), 'conta profissional (Comercial ou Criador)');

  const lista = await api(`${conta}/media`, 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}');
  const posts = lista.data || [];
  conferir(posts.length > 0, `lista de posts (${posts.length} na primeira página${lista.paging?.next ? ', há mais páginas' : ''})`);

  const fotoDe = p => p.media_type === 'VIDEO' ? p.thumbnail_url : p.media_url || p.children?.data?.find(c => c.media_url)?.media_url;
  const comLegenda = posts.filter(p => p.caption).length;
  const comFoto = posts.filter(fotoDe).length;
  const imagens = posts.filter(p => p.media_type !== 'VIDEO');
  conferir(comLegenda > 0, `legendas (${comLegenda} de ${posts.length})`);
  conferir(imagens.length === 0 || imagens.every(p => p.media_url), `media_url nas fotos e carrosséis (${imagens.filter(p => p.media_url).length} de ${imagens.length})`);
  conferir(comFoto === posts.length, `todo post tem uma imagem utilizável (${comFoto} de ${posts.length}; reels usam a capa)`);
  const carrossel = posts.find(p => p.media_type === 'CAROUSEL_ALBUM');
  if (carrossel) conferir((carrossel.children?.data || []).length > 0, `fotos internas dos carrosséis (${carrossel.children?.data?.length || 0} no primeiro)`);

  const amostra = posts.find(fotoDe);
  if (amostra) {
    const r = await fetch(fotoDe(amostra));
    const buf = Buffer.from(await r.arrayBuffer());
    let dims = '';
    try {
      const { carregarSharp } = await import('../admin/imagens.mjs');
      const sharp = await carregarSharp();
      if (sharp) { const m = await sharp(buf).metadata(); dims = ` · ${m.width}x${m.height}`; }
    } catch { /* sharp é opcional */ }
    conferir(r.ok && buf.length > 1000, `download de uma imagem (${Math.round(buf.length / 1024)} KB${dims})`);
  }

  console.log('\nÚltimos posts:');
  for (const p of posts.slice(0, 5)) {
    const leg = (p.caption || '(sem legenda)').replace(/\s+/g, ' ').slice(0, 70);
    console.log(`- ${p.timestamp?.slice(0, 10)} ${p.media_type.padEnd(14)} ${p.permalink}  ${leg}`);
  }

  console.log(falhas ? `\n${falhas} item(ns) com problema. Veja acima.` : '\nFase 0 aprovada: a API entrega tudo o que a sincronização precisa.');
  process.exit(falhas ? 2 : 0);
} catch (e) {
  console.error('\n✘ ' + esconder(e.message));
  if (/190|expired|Invalid OAuth/i.test(e.message)) console.error('O token está inválido ou venceu. Gere outro no painel do app (Meta for Developers).');
  process.exit(1);
}
