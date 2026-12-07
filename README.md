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

**Contato, Quem somos e linhas** (nome, descrição, capa, ordem e visibilidade de cada aba) são editados no **painel de administração** e ficam em `conteudo/site.json` → `conteudo.js`. As fotos do topo e do "Quem somos" continuam nas constantes `HERO` e `SOBRE` do `index.html`.

## Painel de administração

```bash
copy admin\.env.example admin\.env    # defina ADMIN_USER e ADMIN_PASSWORD (primeiro administrador)
npm run admin                         # http://localhost:5180
```

Precisa do Node.js 24.7 ou mais novo (hash de senha argon2id nativo). Login por usuário e senha; quem se cadastra entra como **Usuário**.

| Nível | Pode |
|---|---|
| Usuário | ver o painel (somente leitura) e trocar a própria senha |
| Líder | + aprovar, rejeitar e categorizar produtos do Instagram |
| Gerente | + editar contato, quem somos e linhas, e **publicar** no site |
| Administrador | + usuários (nível, redefinir senha, ativar/desativar) e registro de ações |

- **Primeiro admin**: `ADMIN_USER`/`ADMIN_PASSWORD` no `admin/.env` (usado só se ainda não houver admin) ou `npm run admin:promover -- <usuario>` para promover alguém já cadastrado. Depois, troque a senha no painel e apague as linhas do `.env`.
- **Produtos**: só posts **aprovados** vão para o site (exceto os com hashtag `#roloff…` da aba, que o cliente já marcou, e os vinculados a uma foto do site).
- **Publicar**: com `GITHUB_TOKEN` + `GITHUB_REPO` no `.env`, faz um commit direto no GitHub; sem eles, faz um commit local (`GIT_BIN`) para enviar pelo GitHub Desktop.
- Usuários (com hash de senha) e o registro ficam em `admin/dados/`, fora do Git. O painel não funciona no GitHub Pages: ele precisa rodar num computador ou servidor com Node.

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
conteudo/site.json, conteudo.js   contato, quem somos e linhas (gerados pelo painel)
instagram.js, instagram/   produtos do Instagram (sincronização + aprovações do painel)
admin/                     painel de administração (servidor Node + tela)
img/catalogo/<aba>/        fotos tratadas (+ thumb/)
img/logo.png               placa de madeira do logo
ferramentas/gerar-catalogo.ps1   gera o catálogo a partir das pastas
propostas.html, layouts/, assets/, produtos.js, img/produtos/, img/antes/   propostas antigas (A, B, C)
servidor.js                servidor local simples
```

## Pendências antes de virar o site oficial

- **Nomes das peças**: preencher os `nomes.txt`.
- **Contato**: todos os botões de contato e o formulário abrem o WhatsApp (+55 54 9176-7566). O número é editado no painel (aba Contato).
- Remover `noindex` e `robots.txt`.
