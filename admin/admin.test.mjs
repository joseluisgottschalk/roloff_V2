import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashSenha, conferirSenha, temNivel, validarSenha, validarUsuario } from './auth.mjs';
import { validarContato, validarBanner } from './conteudo.mjs';
import { tratarFotoBanner, carregarSharp } from './imagens.mjs';
import { aplicarAjustes } from '../ferramentas/instagram-publicar.mjs';

test('senha: hash argon2id confere só com a senha certa e nunca guarda o texto', async () => {
  const h = await hashSenha('senha-forte-1');
  assert.match(h, /^argon2id\$m=\d+,t=\d+,p=\d+\$/);
  assert.ok(!h.includes('senha-forte-1'));
  assert.equal(await conferirSenha('senha-forte-1', h), true);
  assert.equal(await conferirSenha('senha-forte-2', h), false);
  assert.notEqual(await hashSenha('senha-forte-1'), h, 'salt diferente a cada hash');
});

test('níveis são cumulativos', () => {
  assert.equal(temNivel({ nivel: 'admin' }, 'gerente'), true);
  assert.equal(temNivel({ nivel: 'gerente' }, 'lider'), true);
  assert.equal(temNivel({ nivel: 'lider' }, 'gerente'), false);
  assert.equal(temNivel({ nivel: 'usuario' }, 'lider'), false);
  assert.equal(temNivel(null, 'usuario'), false);
});

test('validações de cadastro', () => {
  assert.ok(validarSenha('1234567'));
  assert.equal(validarSenha('12345678'), null);
  assert.equal(validarUsuario('maria.silva'), null);
  assert.ok(validarUsuario('Maria Silva'));
});

test('contato: WhatsApp precisa de 55 + DDD e links precisam de https', () => {
  const base = { endereco: 'x', horario: 'x', mapa: 'x' };
  assert.equal(validarContato({ ...base, whatsapp: '+55 (54) 99176-7566' }).whatsapp, '5554991767566');
  assert.throws(() => validarContato({ ...base, whatsapp: '991767566' }));
  assert.throws(() => validarContato({ ...base, whatsapp: '555491767566', instagram: 'javascript:alert(1)' }));
});

test('aprovação de produtos', () => {
  const post = extra => ({ codigo: 'A', nome: 'Mesa', abaSugerida: 'mesas', origemAba: 'palavra', ignorarPorHashtag: false, ...extra });
  assert.equal(aplicarAjustes(post(), {}).status, 'pendente');
  assert.equal(aplicarAjustes(post({ abaSugerida: null }), {}).status, 'a-categorizar');
  assert.equal(aplicarAjustes(post({ origemAba: 'hashtag' }), {}).status, 'aprovado');
  assert.equal(aplicarAjustes(post(), { aprovar: ['A'] }).status, 'aprovado');
  assert.equal(aplicarAjustes(post({ abaSugerida: null }), { aprovar: ['A'] }).status, 'a-categorizar', 'sem aba não aprova');
  assert.equal(aplicarAjustes(post(), { ignorar: ['A'] }).status, 'ignorado');
  assert.equal(aplicarAjustes(post({ ignorarPorHashtag: true }), {}).status, 'ignorado');
  assert.equal(aplicarAjustes(post(), { vincular: { A: 'balancos-03' } }).status, 'aprovado');
  const i = aplicarAjustes(post(), { aba: { A: 'decoracao' }, nome: { A: 'Mesa Cascata' } });
  assert.equal(i.aba, 'decoracao'); assert.equal(i.nomeExibido, 'Mesa Cascata');
});

test('banner: só fotos existentes do site, foco em porcentagem', () => {
  const ok = { img: 'img/hero/direita-aparador.jpg', foco: '38% 50%', alt: 'x' };
  assert.equal(validarBanner([ok, ok, ok])[0].foco, '38% 50%');
  assert.throws(() => validarBanner([ok, ok]), /três/);
  assert.throws(() => validarBanner([ok, ok, { ...ok, img: '../admin/.env' }]));
  assert.throws(() => validarBanner([ok, ok, { ...ok, img: 'img/hero/nao-existe.jpg' }]));
  assert.throws(() => validarBanner([ok, ok, { ...ok, foco: '150% 50%' }]));
  assert.throws(() => validarBanner([ok, ok, { ...ok, foco: 'left; background:url(x)' }]));
});

test('foto do banner: rotação, tamanho máximo, JPG e foco sugerido', async t => {
  const sharp = await carregarSharp();
  if (!sharp) return t.skip('sharp não instalado');
  const png = await sharp({ create: { width: 3000, height: 4000, channels: 3, background: '#8a5a2b' } }).png().toBuffer();
  const r = await tratarFotoBanner(png);
  assert.match(r.arquivo, /^img\/hero\/banner-[0-9a-f]{10}\.jpg$/);
  assert.equal(Math.max(r.w, r.h), 1800);
  assert.equal((await sharp(r.dados).metadata()).format, 'jpeg');
  assert.match(r.foco, /^\d+(\.\d+)?% \d+(\.\d+)?%$/);
  assert.equal(r.aviso, null);
  const pequena = await tratarFotoBanner(await sharp({ create: { width: 600, height: 800, channels: 3, background: '#333' } }).jpeg().toBuffer());
  assert.equal(pequena.w, 600, 'não amplia');
  assert.ok(pequena.aviso, 'avisa resolução baixa');
  await assert.rejects(tratarFotoBanner(Buffer.from('não é imagem')), /imagem válida/);
});
