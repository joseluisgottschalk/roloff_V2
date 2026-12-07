// node --test ferramentas/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lerLegenda, classificar, codigoDoPost, formatarMedida, extrairNome } from './instagram-legenda.mjs';

const amostra = JSON.parse(readFileSync(new URL('../instagram/exemplo-api.json', import.meta.url), 'utf8')).data;
const config = JSON.parse(readFileSync(new URL('../instagram/categorias.json', import.meta.url), 'utf8'));
const porCodigo = Object.fromEntries(amostra.map(m => [codigoDoPost(m.permalink), m]));
const ler = c => lerLegenda(porCodigo[c].caption);
const aba = c => { const m = porCodigo[c]; const info = lerLegenda(m.caption); return classificar(info, config, m.caption.split('\n')[0]); };

test('código do post vem do link (post e reel)', () => {
  assert.equal(codigoDoPost('https://www.instagram.com/p/DbqUlfHli4o/'), 'DbqUlfHli4o');
  assert.equal(codigoDoPost('https://www.instagram.com/reel/DfR-gSVqden/'), 'DfR-gSVqden');
  assert.equal(codigoDoPost('https://www.instagram.com/roloffmoveis/p/DKUb9nMteUD/'), 'DKUb9nMteUD');
});

test('medidas no padrão da Roloff (0.77cm = 77 cm)', () => {
  assert.equal(formatarMedida('1.18mts'), '1,18 m');
  assert.equal(formatarMedida('0.77cm'), '77 cm');
  assert.equal(formatarMedida('78cm'), '78 cm');
  assert.equal(formatarMedida('0.11cm'), '11 cm');
  assert.equal(formatarMedida('2.30mts'), '2,30 m');
  assert.equal(formatarMedida('sob consulta'), 'sob consulta');
});

test('nome da peça sai da primeira linha', () => {
  assert.equal(ler('DbqUlfHli4o').nome, 'Mesa de Centro');
  assert.equal(ler('DayYprxq6nX').nome, 'Mesa Cascata');
  assert.equal(ler('DZcpN0bxWss').nome, 'Balanço Rústico com suporte em V e assento concha');
  assert.equal(ler('DYpmvrpRmp2').nome, 'Carroça Pomerana');
  assert.equal(ler('DU9A0SmkfMa').nome, 'Banco Rei com encosto recortado');
  assert.equal(ler('DV3hfYFETtI').nome, 'Berço Rústico');
  assert.equal(ler('DfR-gSVqden').nome, 'Tratador de pássaros');
  assert.equal(ler('DKUb9nMteUD').nome, 'Louceiro Rústico');
  assert.equal(extrairNome('Lareira ecológica '), 'Lareira ecológica');
});

test('medidas com e sem cabeçalho, abreviadas e sem dois-pontos', () => {
  assert.deepEqual(ler('DbqUlfHli4o').medidas.map(m => `${m.rotulo}=${m.valor}`), ['Largura=1,18 m', 'Profundidade maior=77 cm', 'Altura=36 cm']);
  assert.deepEqual(ler('DZcpN0bxWss').medidas.map(m => `${m.rotulo}=${m.valor}`), ['Largura=2,30 m', 'Profundidade=1,06 m', 'Altura=1,97 m']);
  assert.deepEqual(ler('DV3hfYFETtI').medidas.map(m => m.valor), ['78 cm', '95 cm', '82 cm']);
  assert.equal(ler('DQt6nvZEXCz').medidas.length, 3);          // sem "Medidas:"
  assert.equal(ler('DLYI433xhfd').medidas.length, 3);
  assert.equal(ler('DKUb9nMteUD').medidas[1].rotulo, 'Largura do chapéu');
  assert.equal(ler('DYpmvrpRmp2').medidas.length, 0);           // carroça: texto sem medidas
});

test('destaques e descrição', () => {
  const m = ler('DbqUlfHli4o');
  assert.deepEqual(m.destaques, ['Borda Natural', 'Base flutuante', 'Acabamento em poliuretano']);
  assert.ok(m.descricao[0].startsWith('Mesa de Centro projetada maciça'));
  assert.ok(m.descricao.includes('Projeto exclusivo e único.'));
  assert.ok(!m.descricao.join(' ').includes('Medidas'));
  assert.deepEqual(ler('DfR-gSVqden').descricao, []);           // legenda só com o nome
});

test('aba por palavra-chave nos 12 posts de amostra', () => {
  const esperado = {
    'DfR-gSVqden': 'decoracao', 'DbqUlfHli4o': 'mesas-de-madeira-organica', 'DayYprxq6nX': 'mesas-de-madeira-organica',
    'DZcpN0bxWss': 'balancos', 'DYpmvrpRmp2': 'decoracao', 'DYUgD1sKpaO': 'aparadores-e-louceiros',
    'DV3hfYFETtI': null, 'DU9A0SmkfMa': 'conjuntos-bancos-de-jardim', 'DQt6nvZEXCz': 'poltronas-e-cadeiras',
    'DNY8egQxtSk': 'mesas-de-madeira-organica', 'DLYI433xhfd': 'decoracao', 'DKUb9nMteUD': 'aparadores-e-louceiros'
  };
  for (const [c, a] of Object.entries(esperado)) assert.equal(aba(c).aba, a, c);
});

test('hashtag vence palavra-chave; hashtag de ignorar', () => {
  const info = lerLegenda('Mesa rústica para jardim\n#roloffmesacombancos #gramado');
  assert.deepEqual(classificar(info, config), { aba: 'conjuntos-mesa-com-bancos', origem: 'hashtag' });
  assert.equal(classificar(lerLegenda('Bastidores da oficina #rolofffora'), config).ignorar, true);
  assert.equal(classificar(lerLegenda('Mesa com bancos em pinus'), config).aba, 'conjuntos-mesa-com-bancos'); // palavra mais longa vence "mesa"
  assert.deepEqual(lerLegenda('Banco #RoloffJardim').hashtags, ['#roloffjardim']);
});
