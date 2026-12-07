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

**Banner do topo** (três fotos; no celular aparece só a do meio): editado no painel, na tela Banner. Dá para enviar uma foto nova ou escolher uma do catálogo. Fotos enviadas são tratadas automaticamente pelo `sharp` (instalado com `npm install`):
- correção da rotação;
- no máximo 1800 px, sem ampliar;
- leve ajuste de contraste, cor e nitidez;
- JPG progressivo.

Para o enquadramento, clique no ponto da foto que nunca pode ser cortado; o painel mostra a prévia de como a foto fica no computador e no celular. O mesmo ponto também guia o zoom de entrada do banner. Fotos com menos de 1200 px geram um aviso para enviar o arquivo original (o WhatsApp reduz a qualidade).

**Ambientes** (Externo e Interno, com nome, título e descrição): cada linha pertence a um deles. Quando os dois têm peças, o site mostra a escolha Externo/Interno na barra de abas e separa "Nossas linhas" em dois blocos. Com um ambiente só, o site fica como antes.

**Contato, Quem somos, ambientes e linhas** (nome, descrição, capa, ordem, visibilidade e ambiente de cada aba) são editados no **painel de administração** e ficam em `conteudo/site.json` → `conteudo.js`. As fotos do topo e do "Quem somos" continuam nas constantes `HERO` e `SOBRE` do `index.html`.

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
- **Rascunho e publicação**: o que se edita fica como rascunho (a pré-visualização do painel já mostra) até alguém com nível Gerente clicar em **Publicar**. Com `GITHUB_TOKEN` + `GITHUB_REPO`, publicar faz um commit direto no GitHub. Sem eles, grava os arquivos e faz um commit local (`GIT_BIN`), que depois é enviado pelo GitHub Desktop.
- Usuários (com hash de senha), registro e rascunhos ficam em `admin/dados/` (ou em `ADMIN_DADOS`), fora do Git. O painel não funciona no GitHub Pages: ele precisa rodar num servidor com Node.

### Colocar o painel online (Render)

O site continua no GitHub Pages; só o painel vai para o [Render](https://render.com). Custo: plano Starter com disco de 1 GB, cerca de US$ 7,25/mês. O disco é necessário porque o Render apaga o resto a cada nova versão.

1. **Token do GitHub**: GitHub → Settings → Developer settings → *Fine-grained tokens* → *Generate new token*.
   - *Repository access*: **Only select repositories** → este repositório.
   - *Permissions → Contents*: **Read and write**.
   - Validade: 1 ano. Anote quando vence: sem token válido, o botão Publicar dá erro.
2. **Render**: crie a conta, conecte o GitHub e vá em **New → Blueprint** → escolha este repositório. O `render.yaml` já configura tudo e o Render pede três valores:
   - `GITHUB_TOKEN`: o token do passo 1;
   - `ADMIN_USER` e `ADMIN_PASSWORD`: o primeiro administrador.
3. Abra o endereço `https://roloff-painel.onrender.com` (ou o que o Render mostrar), entre e **troque a senha** em "Minha senha". Depois apague `ADMIN_PASSWORD` em Render → Environment. Os usuários ficam no disco; a variável só é usada enquanto não existe nenhum admin.
4. (Opcional) Endereço próprio, como `painel.roloff.com.br`: Render → Settings → Custom Domains, e um registro CNAME no DNS do domínio.

A cada publicação (e a cada post importado do Instagram) o Render reinstala o painel sozinho. Rascunhos e usuários continuam no disco.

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
render.yaml                configuração do painel no Render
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
