# YGO Proxies

Gerador de proxies de Yu-Gi-Oh! em português: pesquise cartas, monte o deck (ou importe um `.ydk` / YDKe) e baixe um PDF Full HD grátis, no tamanho oficial, pronto para imprimir e recortar.

Site: https://ygoproxies.vercel.app

## O que ele faz

- **Cartas HD em português do Emula Animes.** As ~1.900 cartas em PT recriadas em HD (813 × 1185) aparecem primeiro, limpas: sem "1st Edition", sem "©1996 KAZUKI TAKAHASHI" e sem o selo holográfico.
- **Todas as outras cartas geradas na hora**, em PT quando existe tradução (API do YGOPRODeck) e em inglês quando não existe. O gerador desenha a carta com as molduras e as fontes originais (Matrix Small Caps, Stone Serif), com texto vetorial, então o nome não fica achatado e o texto fica nítido em qualquer tamanho.
- **Escolha de versão por carta:** HD em português ou carta gerada com cada arte alternativa.
- **PDF Full HD grátis:** papel A4, Carta, A3 ou Ofício; tamanho da carta de 70% a 130%; espaço entre cartas; marcas de corte; versos para frente e verso (espelhados por linha).
- **Imagem individual em Full HD** de qualquer carta, também grátis.
- **Importação de deck** `.ydk` e `ydke://` (EDOPro, YGO Omega, YGOPRODeck, Master Duel Meta).

## Como rodar

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`.

## Como funciona

| Rota | O que faz |
| --- | --- |
| `GET /api/search-card?name=&language=pt\|en` | Busca no YGOPRODeck (PT com fallback para EN) e devolve as versões de cada carta. |
| `GET /api/cards?ids=&language=` | Busca várias cartas por código (importação de deck). |
| `GET /api/card-image?id=&lang=&v=&q=preview\|hd` | Imagem da carta. `v=hd:<arquivo>` é a carta HD do Emula, limpa; `v=art:<id>` é a carta gerada com aquela arte. `q=hd` gera JPEG para impressão (carta gerada em 2×, 1626 × 2370). |
| `GET /api/card-art?id=` | Miniatura da carta para a lista de resultados. |

As rotas `/api` respondem com `Access-Control-Allow-Origin: *`: o botão **Imprimir deck** do [Qual deck combina com você?](https://fernandobalbino.github.io/yugioh-qual-deck/) busca as cartas e as imagens HD daqui e monta o PDF no navegador da pessoa.

As imagens são servidas com cache de um ano na CDN da Vercel, então cada carta só é gerada uma vez. Ao mudar o visual do gerador, aumente `RENDER_VERSION` em `src/lib/card-image-url.ts`.

Partes principais:

- `src/services/card-renderer.service.ts`: gerador das cartas (camadas na ordem do YGOCarder, cores calibradas com as cartas do Emula).
- `src/services/render/text-engine.ts`: texto vetorial com opentype.js (kerning, compressão horizontal, justificação).
- `src/services/render/emula-cleaner.ts`: remove "1st Edition", "©" e o selo das cartas HD.
- `src/services/emula.service.ts` e `src/data/emula-index.json`: índice das cartas HD (atualizado on-line uma vez por dia; o arquivo é a cópia de segurança). Para atualizar a cópia: `npx tsx scripts/sync-emula-index.ts`.
- `src/services/pdf-generator.service.ts`: montagem do PDF no navegador.

Para testar o gerador sem abrir o site: `npx tsx scripts/render-sample.ts saida 89631139 en:46986414 s2:23995346`.

## Créditos

- **[Lucas (lucasfrag)](https://github.com/lucasfrag)** — autor do [Yu-Gi-Oh! Proxies](https://github.com/lucasfrag/yugioh-proxy) ([yugioh-proxy.pages.dev](https://yugioh-proxy.pages.dev)). Esta versão usa, com a permissão dele, a coleção de cartas HD em português que ele organizou, a lógica de impressão (tamanhos de papel, escala, espaçamento, versos espelhados) e a importação de `.ydk` / YDKe.
- **[Emula Animes](https://www.youtube.com/watch?v=JqDxDtMwyME)** — criou as cartas HD em português e as compartilha de graça no blog [Cartas Caseiras](https://cartascaseiras.blogspot.com/2021/04/cartas-de-yu-gi-oh-pt-br-para-imprimir.html). Achou um erro numa carta? Avise o criador nos comentários do blog.
- **[Ruan Cardoso](https://github.com/Ruancard)** — autor do [Proxy Maker Brasil](https://www.proxymakerbrasil.com/), base do projeto do lucasfrag.
- **[YGOPRODeck](https://ygoprodeck.com/api-guide/)** — dados das cartas e artes.
- **[Yugipedia](https://yugipedia.com)** — versos oficiais TCG e OCG.
- **[YGOCarder](https://github.com/lauqerm/ygocarder)** (lauqerm) — molduras, ícones e fontes usados pelo gerador, com templates de Grezar, 9558able, SlackerMagician e icycatelf.

Projeto de fã, sem fins lucrativos e sem ligação com a Konami. Yu-Gi-Oh! é marca de Kazuki Takahashi / Konami. Proxies servem para jogar entre amigos e testar decks: não são válidas em torneios e não devem ser vendidas.
