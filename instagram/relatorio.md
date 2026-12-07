# Instagram → site: 12 posts novos

Fonte: arquivo instagram/exemplo-api.json · 2026-12-07 11:25 UTC

- No catálogo: **12** posts (2 ok, 9 a conferir, 1 sem aba)
- Ignorados: 0
- Fotos: 0 baixadas, **14 sem foto** (link vazio ou expirado)

## Posts novos

| Post | Peça | Aba | Situação | Como a aba foi escolhida |
|---|---|---|---|---|
| [DfR-gSVqden](https://www.instagram.com/reel/DfR-gSVqden/) | Tratador de pássaros | Decoração | 🔎 conferir | palavra "tratador" |
| [DbqUlfHli4o](https://www.instagram.com/p/DbqUlfHli4o/) | Mesa de Centro | Mesas de madeira orgânica | 🔎 conferir | palavra "mesa de centro" |
| [DayYprxq6nX](https://www.instagram.com/reel/DayYprxq6nX/) | Mesa Cascata | Mesas de madeira orgânica | 🔎 conferir | palavra "mesa cascata" |
| [DZcpN0bxWss](https://www.instagram.com/p/DZcpN0bxWss/) | Balanço Rústico com suporte em V e assento concha | ↪ balancos-03 | ✅ | palavra "balanco" |
| [DYpmvrpRmp2](https://www.instagram.com/reel/DYpmvrpRmp2/) | Carroça Pomerana | Decoração | 🔎 conferir | palavra "carroca" |
| [DYUgD1sKpaO](https://www.instagram.com/p/DYUgD1sKpaO/) | Aparador | Aparadores e louceiros | 🔎 conferir | palavra "aparador" |
| [DV3hfYFETtI](https://www.instagram.com/p/DV3hfYFETtI/) | Berço Rústico | — | ❓ sem aba |  |
| [DU9A0SmkfMa](https://www.instagram.com/p/DU9A0SmkfMa/) | Banco Rei com encosto recortado | ↪ conjuntos-bancos-de-jardim-06 | ✅ | palavra "banco" |
| [DQt6nvZEXCz](https://www.instagram.com/p/DQt6nvZEXCz/) | Poltrona | Poltronas e cadeiras | 🔎 conferir | palavra "poltrona" |
| [DNY8egQxtSk](https://www.instagram.com/reel/DNY8egQxtSk/) | Mesa Cascata | Mesas de madeira orgânica | 🔎 conferir | palavra "mesa cascata" |
| [DLYI433xhfd](https://www.instagram.com/p/DLYI433xhfd/) | Lareira ecológica | Decoração | 🔎 conferir | palavra "lareira" |
| [DKUb9nMteUD](https://www.instagram.com/p/DKUb9nMteUD/) | Louceiro Rústico | Aparadores e louceiros | 🔎 conferir | palavra "louceiro" |

## O que revisar antes do merge

- **🔎 A conferir (9)** — a aba veio de palavra-chave. Se estiver certa, nada a fazer. Se não, corrija em `instagram/ajustes.json` → `"aba": { "CODIGO": "id-da-aba" }`.
- **❓ Sem aba (1)** — não aparecem no site até ganharem aba: [Berço Rústico](https://www.instagram.com/p/DV3hfYFETtI/). Defina em `"aba"` ou mande para `"ignorar"`.
- Peça que já está no site? Use `"vincular": { "CODIGO": "id-da-foto" }` para não duplicar.

<details><summary>Abas disponíveis</summary>

- `balancos` — Balanços (hashtag #roloffbalanco)
- `conjuntos-bancos-de-jardim` — Conjuntos bancos de jardim (hashtag #roloffjardim)
- `conjuntos-mesa-com-bancos` — Conjuntos mesa com bancos (hashtag #roloffmesacombancos)
- `espreguicadeira` — Espreguiçadeira (hashtag #roloffespreguicadeira)
- `mesas-de-madeira-organica` — Mesas de madeira orgânica (hashtag #roloffmesaorganica)
- `aparadores-e-louceiros` — Aparadores e louceiros (hashtag #roloffaparador)
- `poltronas-e-cadeiras` — Poltronas e cadeiras (hashtag #roloffpoltrona)
- `decoracao` — Decoração (hashtag #roloffdecor)

</details>
