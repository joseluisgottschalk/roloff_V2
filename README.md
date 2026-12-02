# Roloff Móveis — propostas de redesign

Base de teste com **3 propostas de layout** para o site [roloff.com.br](http://www.roloff.com.br/).
Todas mantêm a estrutura do site atual (Quem Somos, Localização, Contato, 7 linhas de produtos, Novidades, redes sociais e endereço) e usam as mesmas 154 fotos de produtos, tratadas.

| Proposta | Estilo | Arquivo |
|---|---|---|
| **A — Serra** | Editorial, creme, tipografia serifada, hero com fotos alternando | [`layouts/a-serra.html`](layouts/a-serra.html) |
| **B — Vitrine** | Catálogo moderno, branco, busca de produtos e menu lateral | [`layouts/b-vitrine.html`](layouts/b-vitrine.html) |
| **C — Galpão** | Rústico escuro, logo de madeira original, carrosséis por linha | [`layouts/c-galpao.html`](layouts/c-galpao.html) |

A página inicial ([`index.html`](index.html)) apresenta as três propostas lado a lado e mostra o antes/depois do tratamento das fotos.

> ⚠️ Ambiente de **teste**: as páginas têm `noindex` para não aparecerem no Google nem competirem com o site oficial.

## Ver localmente

Precisa só do [Node.js](https://nodejs.org/) (sem dependências):

```bash
npm start
# ou
node servidor.js
```

Abra http://localhost:5173.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub (ex.: `roloff-redesign`) e envie esta pasta.
2. No repositório: **Settings → Pages → Build and deployment**
   - *Source*: **Deploy from a branch**
   - *Branch*: **main** / pasta **/(root)** → **Save**
3. Em 1–2 minutos o site fica em `https://SEU-USUARIO.github.io/roloff-redesign/`.

O arquivo `.nojekyll` faz o GitHub servir os arquivos como estão, sem processamento.

## Estrutura

```
index.html            página de escolha das propostas
layouts/              as 3 propostas (A, B, C)
assets/common.js      dados da loja, categorias e ficha ampliada de produto (lightbox)
assets/common.css     estilos compartilhados (lightbox, fotos, animações)
produtos.js           catálogo: 154 produtos (categoria, nome, arquivo da foto)
img/produtos/         fotos tratadas (até 800 px) e miniaturas em thumb/ (640 px)
img/antes/            3 fotos originais para a comparação antes/depois
img/logo.png          placa de madeira original do logo
servidor.js           servidor local simples (Node, sem dependências)
```

## Pendências antes de virar o site oficial

- **Formulário de contato**: hoje abre o programa de e-mail do visitante (`mailto:`). Para produção, ligar a um serviço de envio (ex.: Formspree, backend próprio).
- **WhatsApp**: incluir o número, se houver, nos botões de contato.
- **Fotos novas** do showroom e da fachada deixariam a primeira tela ainda mais forte.
- Remover o `noindex` das páginas na versão final.
