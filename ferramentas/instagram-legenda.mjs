// Leitura das legendas do Instagram e escolha da aba. Funções puras (testadas em instagram-legenda.test.mjs).

/** Sem acentos, minúsculas. */
export const normalizar = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Código do post a partir do link: https://www.instagram.com/p/CODIGO/ ou /reel/CODIGO/ */
export const codigoDoPost = link => {
  const m = String(link ?? '').match(/instagram\.com\/(?:[^/]+\/)?(?:p|reel|tv)\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
};

const RE_HASHTAG = /#[\p{L}\p{N}_]+/gu;
const RE_EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu;

// Onde o nome da peça termina na primeira linha ("Mesa de Centro projetada maciça..." → "Mesa de Centro")
const CORTES_NOME = [',', '.', '!', ';', ' - ', ' projetad', ' macic', ' com madeira', ' em madeira', ' oferecendo', ' feito', ' feita', ' e simbolo', ' e um', ' e uma', ' e o ', ' e a ', ' que '];
const ABREVIACOES = { larg: 'Largura', comp: 'Comprimento', prof: 'Profundidade', alt: 'Altura', diam: 'Diâmetro', esp: 'Espessura' };
const ROTULOS_MEDIDA = /^(larg|comp|prof|alt|diam|esp|borda|tampo|base|assento|encosto|chapeu|tamanho|medida)/;

/** "1.18mts" → "1,18 m" · "0.77cm" (costume de escrever metro como cm) → "77 cm" · "78cm" → "78 cm" */
export function formatarMedida(valor) {
  const m = String(valor).trim().match(/^([\d]+(?:[.,]\d+)?)\s*(mts?|metros?|m|cm)?\.?$/i);
  if (!m) return String(valor).trim();
  let n = parseFloat(m[1].replace(',', '.'));
  const un = (m[2] || '').toLowerCase();
  let emMetros = un.startsWith('m');
  if (un === 'cm' && n < 10 && /[.,]/.test(m[1])) emMetros = true;   // "0.77cm" = 0,77 m
  if (!un) emMetros = n < 10;
  if (emMetros) return n >= 1 ? `${n.toFixed(2).replace('.', ',')} m` : `${Math.round(n * 100)} cm`;
  return `${String(n).replace('.', ',')} cm`;
}

function rotuloCompleto(r) {
  const [primeira, ...resto] = r.trim().split(/\s+/);
  const chave = normalizar(primeira).replace(/[.:]$/, '');
  const base = ABREVIACOES[chave] || (primeira.charAt(0).toUpperCase() + primeira.slice(1));
  return [base, ...resto].join(' ');
}

/** Se a linha é uma medida ("Largura: 1.18mts", "Altura 1.97mts"), devolve {rotulo, valor, original}. */
export function lerMedida(linha) {
  const comDoisPontos = linha.match(/^([^:]{2,40}):\s*(.+)$/);
  const semDoisPontos = linha.match(/^([\p{L}][\p{L} ()]{1,38}?)\s+(\d+(?:[.,]\d+)?\s*(?:mts?|metros?|m|cm)\.?)$/iu);
  const m = comDoisPontos || semDoisPontos;
  if (!m) return null;
  if (!ROTULOS_MEDIDA.test(normalizar(m[1].trim()))) return null;
  if (!/\d/.test(m[2])) return null;
  return { rotulo: rotuloCompleto(m[1]), valor: formatarMedida(m[2]), original: linha };
}

export function extrairNome(primeiraLinha) {
  const linha = primeiraLinha.trim();
  const norm = normalizar(linha);
  let fim = linha.length;
  for (const c of CORTES_NOME) {
    const i = norm.indexOf(c);
    if (i > 2 && i < fim) fim = i;
  }
  let nome = linha.slice(0, fim).trim().replace(/^(a|o|as|os)\s+/i, '');
  if (nome.length > 70) nome = nome.slice(0, 70).replace(/\s+\S*$/, '') + '…';
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/**
 * Lê a legenda e devolve { nome, hashtags, medidas[], destaques[], descricao[] }.
 * - 1ª linha não vazia → nome (cortado no primeiro "projetada", "maciça", vírgula…); a linha inteira abre a descrição
 * - linhas "Rótulo: valor" de dimensão → medidas (com ou sem o cabeçalho "Medidas")
 * - linhas "- item" → destaques
 * - o resto → parágrafos da descrição
 */
export function lerLegenda(legenda = '') {
  const texto = String(legenda ?? '');
  const hashtags = [...new Set((texto.match(RE_HASHTAG) || []).map(normalizar))];
  const linhas = texto.replace(RE_HASHTAG, '').split(/\r?\n/)
    .map(l => l.replace(RE_EMOJI, '').replace(/\s+/g, ' ').trim());

  const iNome = linhas.findIndex(l => l.length > 0);
  if (iNome < 0) return { nome: '', hashtags, medidas: [], destaques: [], descricao: [] };
  const primeira = linhas[iNome];
  const nome = extrairNome(primeira);

  const medidas = [], destaques = [], descricao = [];
  let paragrafo = [];
  const fechaParagrafo = () => { if (paragrafo.length) { descricao.push(paragrafo.join(' ')); paragrafo = []; } };

  // a primeira linha entra na descrição se trouxer mais do que o nome
  if (normalizar(primeira).replace(/[.!]$/, '') !== normalizar(nome)) paragrafo.push(primeira);

  for (const l of linhas.slice(iNome + 1)) {
    if (!l) { fechaParagrafo(); continue; }
    if (/^medidas?\s*:?$/i.test(l)) { fechaParagrafo(); continue; }
    const med = lerMedida(l);
    if (med) { fechaParagrafo(); medidas.push(med); continue; }
    if (/^[-•*]\s+/.test(l)) { fechaParagrafo(); destaques.push(l.replace(/^[-•*]\s+/, '')); continue; }
    paragrafo.push(l);
  }
  fechaParagrafo();
  return { nome, hashtags, medidas, destaques, descricao };
}

/**
 * Escolhe a aba: hashtag cadastrada (certeza) → palavra-chave no nome / 1ª linha (sugestão) → nenhuma.
 * Devolve { aba, origem: 'hashtag'|'palavra'|null, palavra?, ignorar? }
 */
export function classificar(info, config, primeiraLinha = '') {
  const ignorar = (config.ignorarHashtags || []).map(normalizar);
  if (info.hashtags.some(h => ignorar.includes(h))) return { aba: null, origem: 'hashtag', ignorar: true };
  for (const aba of config.abas) {
    if ((aba.hashtags || []).map(normalizar).some(h => info.hashtags.includes(h))) return { aba: aba.id, origem: 'hashtag' };
  }
  for (const alvo of [info.nome, primeiraLinha]) {
    const t = ` ${normalizar(alvo).replace(/[^a-z0-9]+/g, ' ')} `;
    let melhor = null;
    for (const aba of config.abas) for (const p of aba.palavras || []) {
      if (t.includes(` ${normalizar(p)} `) && (!melhor || p.length > melhor.palavra.length)) melhor = { aba: aba.id, palavra: p };
    }
    if (melhor) return { ...melhor, origem: 'palavra' };
  }
  return { aba: null, origem: null };
}
