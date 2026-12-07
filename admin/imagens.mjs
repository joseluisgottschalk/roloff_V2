/*
  Tratamento das fotos do banner (precisa do pacote "sharp", instalado com npm install).

  Ao receber uma foto:
    - corrige a rotação (EXIF) e converte para JPG sRGB
    - reduz para no máximo 1800 px no lado maior (nunca amplia: ampliar não cria detalhe)
    - ajuste leve de níveis (contraste), saturação e nitidez — compensa fotos de celular e a compressão do WhatsApp
    - sugere o enquadramento (ponto de foco): parte do centro e se desloca um pouco para a região de
      destaque que o sharp detecta. Só um pouco, porque em fotos de móveis o detector costuma puxar
      para objetos coloridos (vasos, flores) e cortar a peça. O usuário ajusta o foco no painel.
*/
import { createHash } from 'node:crypto';
import { Erro } from './auth.mjs';

let sharp;
export async function carregarSharp() {
  if (sharp === undefined) { try { sharp = (await import('sharp')).default; } catch { sharp = null; } }
  return sharp;
}

const FORMATOS = ['jpeg', 'png', 'webp', 'avif', 'tiff'];
const PESO_DESTAQUE = 0.3;   // quanto a sugestão se afasta do centro em direção ao ponto de destaque (0 = centro, 1 = destaque)
const MIN_ALTURA = 1200;     // abaixo disso a foto fica mole em tela grande

async function exigirSharp() {
  const s = await carregarSharp();
  if (!s) throw new Erro(500, 'O tratamento de imagens não está instalado no servidor (rode "npm install").');
  return s;
}

// Ponto de foco sugerido, em porcentagem ("x% y%"), para recortes verticais como as colunas do banner
export async function sugerirFoco(entrada) {
  const s = await exigirSharp();
  const { width: w, height: h } = await s(entrada).metadata();
  const H = 600, W = 300;   // recorte vertical de teste (proporção parecida com as colunas)
  const r = await s(entrada).resize(W, H, { fit: 'cover', position: s.strategy.attention }).toBuffer({ resolveWithObject: true });
  const escala = Math.max(W / w, H / h);
  const ax = r.info.attentionX != null ? r.info.attentionX / (w * escala) : 0.5;
  const ay = r.info.attentionY != null ? r.info.attentionY / (h * escala) : 0.5;
  const mistura = v => Math.round((50 + (v * 100 - 50) * PESO_DESTAQUE) * 10) / 10;
  return `${mistura(ax)}% ${mistura(ay)}%`;
}

export async function tratarFotoBanner(buf) {
  const s = await exigirSharp();
  let meta;
  try { meta = await s(buf).metadata(); } catch { throw new Erro(400, 'Arquivo não é uma imagem válida.'); }
  if (!FORMATOS.includes(meta.format)) throw new Erro(400, meta.format === 'heif' ? 'Fotos HEIC do iPhone: envie em JPG (no iPhone, Ajustes → Câmera → Formatos → Mais compatível).' : 'Envie a foto em JPG, PNG ou WebP.');
  const { data, info } = await s(buf, { failOn: 'error' })
    .rotate()
    .resize(1800, 1800, { fit: 'inside', withoutEnlargement: true })
    .normalise({ lower: 1, upper: 99 })
    .modulate({ saturation: 1.04 })
    .sharpen({ sigma: 0.7 })
    .toColourspace('srgb')
    .jpeg({ quality: 86, mozjpeg: true, progressive: true })
    .toBuffer({ resolveWithObject: true });
  const nome = `img/hero/banner-${createHash('sha1').update(data).digest('hex').slice(0, 10)}.jpg`;
  const aviso = Math.max(info.width, info.height) < MIN_ALTURA
    ? `Resolução baixa (${info.width}×${info.height}): em telas grandes a foto pode ficar sem nitidez. Se puder, envie o arquivo original da câmera (fotos enviadas pelo WhatsApp perdem qualidade).`
    : null;
  return { arquivo: nome, dados: data, w: info.width, h: info.height, foco: await sugerirFoco(data), aviso };
}
