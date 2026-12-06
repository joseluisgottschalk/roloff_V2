# Roloff Móveis — site (versão de teste)

Site da [Roloff Móveis](http://www.roloff.com.br/) no layout escolhido pelo cliente (proposta **C — Galpão**: rústico escuro, logo de madeira original).

- **`index.html`** — o site.
- **`propostas.html`** — as 3 propostas de layout originais (A, B e C), mantidas para consulta.

> ⚠️ Ambiente de **teste**: as páginas têm `noindex` e há um `robots.txt` bloqueando buscadores, para não competir com o site oficial. Remova os dois na versão final.

## Abas de produtos = pastas de fotos

As abas do site são geradas a partir das pastas em `Roloff_Imagens` (ao lado desta pasta):

```
Roloff_Imagens/
  Balanços/                      → aba "Balanços"
  Conjuntos bancos de jardim/    → aba "Conjuntos bancos de jardim"
  Conjuntos mesa com bancos/     → aba "Conjuntos mesa com bancos"
  Espreguiçadeira/               → aba "Espreguiçadeira"
```

Para **adicionar fotos ou criar uma aba nova**, coloque as fotos na pasta (ou crie uma pasta nova) e rode, dentro da pasta `roloff`:

```powershell
powershell -ExecutionPolicy Bypass -File ferramentas\gerar-catalogo.ps1
```

O script redimensiona as fotos (1600 px + miniatura de 800 px), aplica um ajuste leve de cor e nitidez, grava em `img/catalogo/` e reescreve o `catalogo.js`. Depois é só fazer commit e push.

**Nomes das peças:** por padrão cada foto vira "Modelo 01", "Modelo 02"… Para dar nomes, crie um `nomes.txt` dentro da pasta da aba:

```
WhatsApp Image 2026-12-05 at 10.55.57.jpeg = Balanço Pergolado com Floreira
```

**Textos e fotos de destaque** (descrição de cada aba, capa, fotos do topo e do "Quem somos") ficam no início do `<script>` do `index.html`, nas constantes `TEXTOS`, `CAPAS`, `HERO` e `SOBRE`.

## Ver localmente

Precisa só do [Node.js](https://nodejs.org/):

```bash
npm start
```

Abra http://localhost:5173.

## Publicar no GitHub Pages

Repositório **público** → **Settings → Pages** → *Deploy from a branch* → **main** / **(root)** → **Save**.
Em 1–2 minutos o site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

## Estrutura

```
index.html                 site (proposta C)
catalogo.js                abas e fotos (gerado pelo script)
img/catalogo/<aba>/        fotos tratadas (+ thumb/)
img/logo.png               placa de madeira do logo
ferramentas/gerar-catalogo.ps1   gera o catálogo a partir das pastas
propostas.html, layouts/, assets/, produtos.js, img/produtos/, img/antes/   propostas antigas (A, B, C)
servidor.js                servidor local simples
```

## Pendências antes de virar o site oficial

- **Formulário de contato**: hoje abre o e-mail do visitante (`mailto:`). Ligar a um serviço de envio (ex.: Formspree).
- **Nomes das peças**: preencher os `nomes.txt`.
- **WhatsApp**: incluir o número, se houver.
- Remover `noindex` e `robots.txt`.
