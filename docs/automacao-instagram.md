# Plano — catálogo do site alimentado pelo Instagram

**Objetivo:** cada peça postada no Instagram da Roloff (@roloffmoveis) aparece no site, na aba certa, com o nome e as medidas que já estão na legenda. Ninguém precisa copiar fotos à mão, e nada vai ao ar sem uma conferência rápida.

## Como vai funcionar

```
Instagram (@roloffmoveis)
   │  API oficial (Instagram API with Instagram Login)
   ▼
GitHub Action — todo dia às 6h (ou quando alguém clicar em "Run")
   1. busca os posts novos (foto, carrossel, reel)
   2. baixa as imagens (no reel, a capa) e gera tamanho grande + miniatura
   3. lê a legenda: 1ª linha = nome · bloco "Medidas" = medidas · resto = descrição
   4. escolhe a aba pela hashtag (#balanco → Balanços); sem hashtag, tenta por palavra-chave
   5. abre um Pull Request "Instagram: N peças novas" com tudo pronto
   ▼
Revisão (no GitHub, pelo celular ou PC)
   · confere aba e nome; corrige no arquivo se precisar
   · posts que não são produto → "ignorar"
   · clica em Merge
   ▼
GitHub Pages publica o site atualizado (1–2 min)
```

O Pull Request é o "freio": a automação faz todo o trabalho, mas uma pessoa confirma antes de publicar. Isso evita que post pessoal, foto de cliente ou vídeo de bastidores entre no catálogo.

## Categorias por hashtag

O cliente passa a usar uma hashtag de linha em cada post de produto. Proposta inicial, ajustável no arquivo `instagram/categorias.json`:

| Hashtag | Aba no site |
|---|---|
| `#roloffbalanco` | Balanços |
| `#roloffjardim` | Conjuntos bancos de jardim |
| `#roloffmesacombancos` | Conjuntos mesa com bancos |
| `#roloffespreguicadeira` | Espreguiçadeira |
| `#roloffmesaorganica` | 🆕 Mesas de madeira orgânica |
| `#roloffaparador` | 🆕 Aparadores e louceiros |
| `#roloffpoltrona` | 🆕 Poltronas e cadeiras |
| `#roloffdecor` | 🆕 Decoração |
| `#rolofffora` | não publicar no site |

As hashtags têm o prefixo `roloff` para não se misturarem com hashtags populares.

**Posts sem hashtag** (inclusive os 337 antigos): a automação sugere a aba por palavras da primeira linha, por exemplo "Balanço…" → Balanços e "Mesa Cascata…" / "madeira orgânica" → Mesas de madeira orgânica. A sugestão vem marcada como **a conferir** no Pull Request. Se nenhuma palavra bater, o post vai para a lista **"A categorizar"**, que não aparece no site.

Um tipo de peça novo vira uma aba nova sozinho: basta acrescentar a hashtag no `categorias.json`.

## O que muda no site

- **A ficha da peça ganha descrição, medidas e o link "Ver no Instagram".**
- **Carrossel vira galeria:** um post com várias fotos vira uma peça com várias fotos na ficha ampliada.
- **Reels:** entra a capa do vídeo, e a ficha ganha o botão "Ver vídeo" (link para o reel). A capa costuma ter qualidade menor; para peças importantes, vale pedir uma foto ao cliente.
- **As fotos das pastas (`Roloff_Imagens`) continuam valendo.** O site junta as duas fontes. Para um post que mostra uma peça que já está no site, basta anotar em `instagram/ajustes.json` → `"vincular"` ("este post = Balanços modelo 03"). Assim a peça ganha nome e medidas sem aparecer duas vezes.
  - Já identificados: o post do Balanço em V (jun/26) parece ser **Balanços · Modelo 03**, e o do Banco Rei (fev/26) parece ser **Conjuntos bancos de jardim · Modelo 06**.

## Arquivos novos no repositório

```
.github/workflows/instagram.yml        agendamento diário + execução manual + renovação do token   (Fase 3)
ferramentas/sync-instagram.mjs         busca posts, baixa e trata imagens, gera dados e relatório  ✅ Fase 1
ferramentas/instagram-legenda.mjs      lê nome, medidas e destaques da legenda; escolhe a aba       ✅ Fase 1
ferramentas/instagram-legenda.test.mjs testes com as legendas reais (npm test)                      ✅ Fase 1
instagram/categorias.json              abas: hashtags e palavras-chave                              ✅ Fase 1
instagram/ajustes.json                 decisões manuais: ignorar, vincular, forçar aba, trocar nome ✅ Fase 1
instagram/exemplo-api.json             amostra com os 12 posts públicos (formato da API)            ✅ Fase 1
instagram/posts.json                   posts importados (gerado)
instagram/relatorio.md                 resumo da execução, vira o texto do Pull Request (gerado)
instagram.js                           dados para o site (gerado; o site passa a usar na Fase 2)
img/instagram/                         fotos (+ thumb/)
```

### Fase 1 — como rodar

```powershell
npm test                     # testes do leitor de legendas
npm run instagram:exemplo    # sincroniza a amostra local (sem API, sem fotos)
$env:IG_TOKEN = "..."; npm run instagram    # API real, depois da Fase 0
```

Para redimensionar as fotos, instale o pacote opcional `sharp` (`npm install`). Sem ele, as fotos são salvas no tamanho em que o Instagram entrega (até ~1440 px). Rodar de novo é seguro: posts já importados não são relidos (use `--reprocessar` para reler), mas as decisões do `ajustes.json` são reaplicadas e as fotos que faltam são baixadas de novo.

**Resultado com a amostra:** dos 12 posts, 9 receberam aba por palavra-chave (a conferir), 2 foram vinculados a peças que já estão no site (Balanço em V → `balancos-03`, Banco Rei → `conjuntos-bancos-de-jardim-06`) e 1 ficou sem aba (Berço Rústico). As medidas foram padronizadas: "0.77cm", no costume da Roloff, vira "77 cm", e "1.18mts" vira "1,18 m".

**Atualização (painel de administração):** a revisão passou para o painel (`npm run admin`, aba Produtos). Os status agora são `aprovado`, `pendente`, `a-categorizar` e `ignorado`. Só posts **aprovados** entram no `instagram.js`: os aprovados no painel, os vinculados a uma foto do site e os que têm a hashtag `#roloff…` da aba. As regras ficam em `ferramentas/instagram-publicar.mjs`, usadas pelo script e pelo painel. O site já lê o `instagram.js`, o que adianta parte da Fase 2:
- peças vinculadas ganham nome, descrição, medidas e o link "Ver no Instagram";
- posts aprovados com foto entram na aba deles;
- abas novas aparecem quando têm peças.

### Fase 2 — feita em 08/12/2026

- Primeira sincronização real: `npm run instagram -- --limite 25`. Os 25 posts mais recentes estão em `instagram/posts.json`, com 34 fotos em `img/instagram/` (cerca de 14 MB). Os 12 posts da amostra foram relidos da API (`--reprocessar`), porque um carrossel da amostra tinha uma foto a menos.
- Situação: 2 aprovados (os vinculados), 20 pendentes com aba sugerida e 3 sem aba (Berço Rústico, "Conj", Caixa de lenha rústica). **Só entram no site depois de aprovados no painel** (aba Produtos).
- A ficha da peça agora tem:
  - **galeria para carrosséis**, com miniaturas sobre a foto. As setas, o teclado e o deslize passam pelas fotos da peça e depois vão para a próxima peça. O contador mostra "foto 2 de 3".
  - o botão **"Ver vídeo no Instagram"** nos reels e "Ver no Instagram" nos outros posts.
  - o pedido de orçamento no WhatsApp com o link da foto que está na tela.
- Testado no navegador com um `instagram.js` temporário (todos os posts com aba aprovados), no computador e no celular. O arquivo foi restaurado depois.

### Fase 3 — automação (08/12/2026)

`.github/workflows/instagram.yml` roda **todo dia às 6h** (Brasília), ou quando alguém clica em **Actions → Instagram → Run workflow**:
1. Confere a validade do token (`instagram-token.mjs --status`). Se faltarem menos de 10 dias, ou se o token não valer mais, abre (ou comenta) a issue **"Token do Instagram: renovar"** com o passo a passo. O GitHub avisa por e-mail.
2. Busca os 25 posts mais recentes, baixa as fotos dos novos e **grava direto na main** (commit "Instagram → site: N posts novos"). Sem post novo, não faz commit.
3. O resumo da execução aparece na própria página da Action.

**Mudança em relação ao plano original: sem Pull Request.** A revisão passou para o painel. Posts novos entram como **pendentes** e só aparecem no site depois de aprovados lá (aba Produtos). O painel publica a partir da versão mais nova da main, então vê os posts que a Action trouxe. A exceção são os posts com a hashtag `#roloff…` da aba, que entram no site direto.

**Secrets necessários** (GitHub → Settings → Secrets and variables → Actions → New repository secret), com os valores do `instagram/.env`:

| Secret | Valor |
|---|---|
| `IG_TOKEN` | o token de 60 dias (linha `IG_TOKEN=` do `.env`) |
| `IG_USER_ID` | `17841400848314282` |
| `META_APP_SECRET` | a chave secreta do app (linha `META_APP_SECRET=`) |

**Renovar o token (a cada ~60 dias, quando a issue abrir):**
1. Graph API Explorer → app Roloff Site → permissões `instagram_basic`, `pages_show_list`, `business_management` → Generate Access Token.
2. Colar no `instagram/.env` e rodar `npm run instagram:token`.
3. Atualizar o secret `IG_TOKEN` no GitHub com a linha nova e fechar a issue.

**Atenção:** o GitHub desliga agendamentos de repositórios sem nenhum commit por 60 dias. Os commits dos posts novos e do painel mantêm o agendamento ativo. Se ele for desligado, aparece um botão "Enable workflow" na aba Actions.

## O que o cliente precisa fazer (uma vez, ~20 min)

1. **Conta profissional no Instagram:** Configurações → Tipo de conta → Comercial ou Criador de conteúdo. Pelo perfil, provavelmente já é.
2. **Aceitar o convite de testador** do app: no Instagram, Configurações → Apps e sites → Convites de testador. O convite é enviado depois do passo 3 da lista seguinte.
3. **Começar a usar as hashtags** nos posts de produto. Pode ser no fim da legenda, ou num comentário logo depois de postar.

## O que nós (desenvolvimento) fazemos

1. Criar um app em **Meta for Developers** (tipo Business) e adicionar o produto **Instagram API with Instagram Login**, com a permissão `instagram_business_basic` (só leitura).
2. Convidar @roloffmoveis como testador do app. Enquanto o app fica em modo de desenvolvimento e só lê a própria conta da Roloff, **não precisa de revisão da Meta**.
3. Gerar o token no painel do app e guardar em **GitHub → Settings → Secrets** como `IG_TOKEN`. O token **nunca** vai para o site nem para o código.
4. Criar um token do GitHub de escopo mínimo (só "Secrets: write" neste repositório) como `GH_PAT`, para a Action renovar o `IG_TOKEN` sozinha.

### Fase 0 — aprovada em 08/12/2026

Resultado de `npm run instagram:prova`: conta @roloffmoveis (Comercial, 337 posts); 25 posts por página, todos com legenda e imagem utilizável (`media_url` nas fotos e carrosséis, capa nos reels); fotos internas dos carrosséis; download de imagem ok (720x1280).

Como ficou montado:
- App **Roloff Site** (ID `2038557403504556`) no portfólio empresarial **Roloff Móveis** (ID `2100916263954104`).
- O Instagram @roloffmoveis (ID `17841400848314282`) pertence ao portfólio do cliente, **Móveis & Decor**, e foi compartilhado com o Roloff Móveis como parceiro, com **acesso parcial (Conteúdo)**. @roloffmoveis também é Testador do Instagram no app.
- A configuração "login unificado" do app só gera token de usuário do sistema (que não vence) se o portfólio tiver **controle total** do Instagram. Por isso a prova usou um **token de usuário do Graph API Explorer** com `instagram_basic`, `pages_show_list` e `business_management`, mais `IG_USER_ID=17841400848314282` no `instagram/.env`.
- **Decisão (08/12/2026): token de 60 dias**, sem pedir controle total ao cliente. `npm run instagram:token` troca o token do Explorer por um de 60 dias e grava no `instagram/.env`. Precisa de `META_APP_SECRET` no mesmo arquivo. `-- --status` mostra a validade e sai com código 2 se faltarem menos de 10 dias.
- **Teste de renovação:** trocar de novo um token de 60 dias devolve outro com o **mesmo vencimento** (não estende). Além disso, o "acesso aos dados" vence em 90 dias e só volta com um novo login. Na prática, **a cada ~60 dias** alguém gera um token novo no Graph API Explorer (app Roloff Site; permissões `instagram_basic`, `pages_show_list`, `business_management`), cola no `.env` e roda `npm run instagram:token`. Na Fase 3, a Action avisa com 10 dias de antecedência e o token vai para o secret do GitHub.
- Primeiro token de 60 dias: vence em **06/02/2027**.
- A configuração "API do Instagram (login unificado)", criada a partir do modelo, tem permissões a mais (anúncios, mensagens, publicação) e não é usada. Pode ser apagada.

## Fases

| Fase | Entrega | Esforço |
|---|---|---|
| **0. Prova** | App criado, token gerado, uma consulta real à API mostrando posts, legendas e links das imagens | 1–2 h + o cliente aceitar o convite |
| **1. Sincronização** ✅ | Script que gera `posts.json` e as fotos, rodando manualmente; categorias por hashtag e palavra-chave | feito em 07/12/2026 |
| **2. Site** ✅ | Abas juntando as pastas e o Instagram; ficha com descrição, medidas, galeria e link | feito em 08/12/2026 |
| **3. Automação** ✅ | Action diária gravando os posts novos (pendentes até aprovação no painel); aviso em issue quando o token estiver para vencer | feito em 08/12/2026; falta cadastrar os secrets |
| **4. Histórico** | Importar os 337 posts antigos num Pull Request grande, categorizar e marcar o que ignorar | 2–4 h (a maior parte é revisão) |

## Riscos e cuidados

- **Token expira em 60 dias** e não se renova sozinho (testado em 08/12/2026). A Action abre uma issue 10 dias antes. Se ninguém renovar, o site fica sem posts novos; nada quebra.
- **Os links das imagens do Instagram expiram.** Por isso as fotos são baixadas para o repositório, e o site nunca depende do Instagram para mostrar fotos.
- **Campo `media_url` da API:** a documentação atual da Meta é ambígua sobre ele estar disponível para a própria conta. **A Fase 0 existe para confirmar isso antes de escrever o resto.** Alternativa, se faltar: usar a `thumbnail_url` ou a Business Discovery API.
- **Qualidade:** o Instagram entrega no máximo cerca de 1440 px, e a capa de reel é menor. É suficiente para o catálogo, mas a primeira tela continua melhor com fotos originais.
- **Privacidade:** posts com clientes ou casas de clientes só entram se o cliente quiser. É mais um motivo para manter a revisão por Pull Request.
- **Copiar as fotos direto do Instagram por programa está descartado:** vai contra as regras do Instagram e para de funcionar com facilidade.

## Alternativa mais simples (se a API não for viável)

Um widget pronto (Behold, Elfsight, SnapWidget) mostrando o feed numa seção "Siga no Instagram". Funciona em 15 min, mas **não separa por aba** nem traz as medidas para a ficha. Serve como complemento, não como substituto.

## Referências

- [Instagram API with Instagram Login — visão geral](https://developers.facebook.com/documentation/instagram-platform/overview)
- [Business Login for Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)
- [Renovação do token (refresh_access_token)](https://developers.facebook.com/documentation/instagram-platform/reference/refresh_access_token)
- [Referência do objeto de mídia](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media)
- [Changelog da plataforma](https://developers.facebook.com/docs/instagram-platform/changelog) (a Basic Display API foi desligada em 4/12/2024)
