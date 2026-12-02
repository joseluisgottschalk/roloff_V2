/* Roloff Móveis — dados e utilidades compartilhadas pelos layouts */
(function () {
  const BASE = (document.currentScript && document.currentScript.dataset.base) || '../';

  const LOJA = {
    nome: 'Roloff Móveis',
    fone: '(54) 3298-3232',
    foneLink: 'tel:+555432983232',
    email: 'moveis@roloff.com.br',
    horario: 'Aberto todos os dias, das 9h às 18h',
    endereco: 'Rodovia RS-235, km 25 — Linha Araripe',
    cidade: 'Gramado (RS) · CEP 95670-000 · Caixa Postal 407',
    referencia: 'A 2 km do pedágio da EGR, entre Gramado e Nova Petrópolis.',
    facebook: 'https://www.facebook.com/moveisroloff/',
    instagram: 'https://www.instagram.com/roloffmoveis',
    mapa: 'https://maps.google.com/maps?q=Roloff+M%C3%B3veis+RS-235+Linha+Araripe+Gramado+RS&z=13&output=embed',
    mapaLink: 'https://www.google.com/maps/search/?api=1&query=Roloff+M%C3%B3veis+Gramado+RS'
  };

  const SOBRE = [
    'Gostaríamos de apresentar um pouco mais sobre a Roloff Móveis, empresa familiar que vem atuando no município de Gramado, na Serra Gaúcha, e que se transformou de uma modesta loja de móveis em uma referência de alta qualidade nos produtos oferecidos aos seus clientes.',
    'O ambiente idealizado para apresentar nossos produtos foi escolhido para proporcionar uma experiência única: você vê cada peça no lugar para o qual ela foi pensada, totalmente ligada à natureza.',
    'Nosso showroom tem 1.000 m² de área útil, com uma ampla linha de produtos nos estilos Rústico, Colonial, Demolição, Junco, Jardim & Piscina e Artesanato. Agilidade, flexibilidade e um atendimento diferenciado marcam o jeito de fazer negócios desta família.',
    'Este espaço foi feito para você. Por favor, entre e fique à vontade!'
  ];

  const CATS = [
    { id: 'jardim-a-piscina', nome: 'Jardim & Piscina', capa: 'conj-paris', desc: 'Espreguiçadeiras, bancos e conjuntos para áreas externas.' },
    { id: 'demolicao', nome: 'Demolição', capa: 'conj-banco-almofada', desc: 'Madeira de demolição com história, transformada em peças únicas.' },
    { id: 'rustico', nome: 'Rústico', capa: 'conjunto-rei-dormente', desc: 'Toras, raízes e dormentes em peças robustas e cheias de caráter.' },
    { id: 'escovado', nome: 'Escovado', capa: 'mesa-retangular-1-60x0-90', desc: 'Acabamento escovado que realça os veios da madeira.' },
    { id: 'junco', nome: 'Junco', capa: 'conjunto-cha-junco', desc: 'Fibras trançadas, leves e aconchegantes.' },
    { id: 'palha', nome: 'Palha', capa: 'mesa-retangular-palha', desc: 'Cadeiras e conjuntos com assento de palha tradicional.' },
    { id: 'artesanato', nome: 'Artesanato', capa: 'garrafoes-coloridos', desc: 'Garrafões, vidros e objetos decorativos.' }
  ];

  // Os 9 itens que o site atual mostra como "Novidades" na home
  const NOVIDADES = ['banco-floreira', 'mesa-quadrada-demolicao', 'mesa-retangular-com-base-laqueada', 'conj-banco-mosaico',
    'balanco-rustico-em-v', 'balanco-clean-losango', 'conj-banco-almofada', 'conj-banco-ripado', 'aparador-luis-xv-demolicao-1-20x0-40-0-90cm'];

  // Fotos de ambiente com bom enquadramento para destaques (hero/banners)
  const DESTAQUES = ['conjunto-rei-dormente', 'conj-paris', 'banco-de-peroba-3-lugares', 'conj-banco-almofada',
    'chaise-dupla', 'mesa-rustica-retangular-modelo-pe-indio', 'conj-banco-mosaico', 'conjunto-dormente'];

  const PRODUTOS = (window.PRODUTOS || []).map(p => ({ ...p, alto: p.h > p.w * 1.05 }));
  const porSlug = Object.fromEntries(PRODUTOS.map(p => [p.f, p]));
  const catNome = id => (CATS.find(c => c.id === id) || {}).nome || '';
  const img = (f, grande) => `${BASE}img/produtos/${grande ? '' : 'thumb/'}${f}.jpg`;
  const doCat = id => PRODUTOS.filter(p => p.cat === id);
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  /* ---------- Lightbox de produto ---------- */
  let lista = [], idx = 0, box;
  function montaBox() {
    box = document.createElement('div');
    box.className = 'rl-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <div class="rl-box__bg" data-close></div>
      <div class="rl-box__card">
        <button class="rl-box__x" data-close aria-label="Fechar">×</button>
        <button class="rl-box__nav rl-box__prev" aria-label="Anterior">‹</button>
        <figure class="rl-box__fig"><img alt=""></figure>
        <button class="rl-box__nav rl-box__next" aria-label="Próximo">›</button>
        <div class="rl-box__info">
          <span class="rl-box__cat"></span>
          <h3 class="rl-box__tit"></h3>
          <p class="rl-box__txt">Peça disponível no nosso showroom em Gramado. Fale com a gente para medidas, acabamentos e prazos.</p>
          <div class="rl-box__acts">
            <a class="rl-box__btn rl-box__mail">Pedir orçamento</a>
            <a class="rl-box__btn rl-box__btn--ghost" href="${LOJA.foneLink}">Ligar ${LOJA.fone}</a>
          </div>
        </div>
      </div>`;
    document.body.appendChild(box);
    box.addEventListener('click', e => { if (e.target.hasAttribute('data-close')) fecha(); });
    box.querySelector('.rl-box__prev').onclick = () => mostra(idx - 1);
    box.querySelector('.rl-box__next').onclick = () => mostra(idx + 1);
    document.addEventListener('keydown', e => {
      if (!box.classList.contains('on')) return;
      if (e.key === 'Escape') fecha();
      if (e.key === 'ArrowLeft') mostra(idx - 1);
      if (e.key === 'ArrowRight') mostra(idx + 1);
    });
  }
  function mostra(i) {
    idx = (i + lista.length) % lista.length;
    const p = lista[idx];
    const im = box.querySelector('img');
    im.src = img(p.f, true); im.alt = p.t;
    box.querySelector('.rl-box__fig').classList.toggle('alto', p.alto);
    box.querySelector('.rl-box__cat').textContent = catNome(p.cat);
    box.querySelector('.rl-box__tit').textContent = p.t;
    box.querySelector('.rl-box__mail').href =
      `mailto:${LOJA.email}?subject=${encodeURIComponent('Orçamento: ' + p.t)}`;
  }
  function abre(slug, contexto) {
    if (!box) montaBox();
    lista = contexto && contexto.length ? contexto : PRODUTOS;
    const i = lista.findIndex(p => p.f === slug);
    mostra(i < 0 ? 0 : i);
    box.classList.add('on');
    document.documentElement.style.overflow = 'hidden';
  }
  function fecha() { box.classList.remove('on'); document.documentElement.style.overflow = ''; }

  /* Clique em qualquer [data-produto] abre o lightbox, com navegação dentro do grupo [data-grupo] */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-produto]');
    if (!el) return;
    e.preventDefault();
    const grupo = el.closest('[data-grupo]');
    const ctx = grupo ? [...grupo.querySelectorAll('[data-produto]')].map(n => porSlug[n.dataset.produto]).filter(Boolean) : null;
    abre(el.dataset.produto, ctx);
  });

  /* Revela elementos com [data-reveal] ao rolar */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -8% 0px' }) : null;
  function observa(root) { (root || document).querySelectorAll('[data-reveal]:not(.in)').forEach(n => io ? io.observe(n) : n.classList.add('in')); }
  document.addEventListener('DOMContentLoaded', () => observa());

  window.ROLOFF = { BASE, LOJA, SOBRE, CATS, NOVIDADES, DESTAQUES, PRODUTOS, porSlug, catNome, img, doCat, esc, abre, observa };
})();
