# YGO Proxies

Gerador de proxies de Yu-Gi-Oh! em português: pesquise cartas, monte o deck (ou importe um `.ydk` / YDKe) e baixe um PDF Full HD ou 4K grátis, com as cartas a 102,5% do tamanho oficial, pronto para imprimir e recortar.

Site: https://ygoproxies.vercel.app

## O que ele faz

- **Cartas HD em português do Emula Animes.** As ~1.900 cartas em PT recriadas em HD (813 × 1185) aparecem primeiro, limpas: sem "1st Edition", sem "©1996 KAZUKI TAKAHASHI" e sem o selo holográfico.
- **Todas as outras cartas geradas na hora**, em PT quando existe tradução e em inglês quando não existe. O texto em PT vem, nesta ordem, da API do YGOPRODeck, do banco de dados oficial da Konami (`src/data/pt-oficial.json`) e, para cartas que a Konami nunca publicou em português, de uma tradução nossa, não oficial (`src/data/pt-nossa.json`). Os dois arquivos são gerados no repositório do [Qual deck combina com você?](https://github.com/FernandoBalbino/yugioh-qual-deck) com `node scripts/pt-nossa.mjs <pasta>`. A busca por nome em português também encontra essas cartas. O gerador desenha a carta com molduras HD (as do [kooriookami/yugioh-card](https://github.com/kooriookami/yugioh-card) ampliadas 4× com Real-ESRGAN; Pêndulo usa as do YGOCarder) e as fontes originais (Matrix Small Caps, Stone Serif), com texto vetorial, então o nome não fica achatado e o texto fica nítido em qualquer tamanho. O nome do atributo sai em português no ícone (LUZ, TREVAS, MAGIA…).
- **Artes HD:** as artes das cartas das listas do [Qual deck combina com você?](https://fernandobalbino.github.io/yugioh-qual-deck/) foram ampliadas 4× com Real-ESRGAN (modelo anime) e ficam no [ygoproxies-hd-art](https://github.com/FernandoBalbino/ygoproxies-hd-art) (GitHub Pages). As outras cartas usam a arte do YGOPRODeck.
- **Escolha de versão por carta:** HD em português ou carta gerada com cada arte alternativa.
- **PDF Full HD ou 4K grátis:** Full HD é a carta gerada em 1626 × 2370 (~700 dpi); 4K é 2788 × 4064 (~1.200 dpi, PDF cerca de 2× maior). Papel A4, Carta, A3 ou Ofício; tamanho da carta de 70% a 130% (padrão 102,5%, para compensar o corte à mão); espaço entre cartas; marcas de corte; versos para frente e verso (espelhados por linha).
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
| `GET /api/card-image?id=&lang=&v=&q=preview\|hd\|4k` | Imagem da carta. `v=hd:<arquivo>` é a carta HD do Emula, limpa; `v=art:<id>` é a carta gerada com aquela arte. `q=hd` gera JPEG para impressão (carta gerada em 2×, 1626 × 2370); `q=4k`, em 2788 × 4064 (no máximo 4,4 MB, o limite de resposta da Vercel é 4,5 MB). |
| `GET /api/card-art?id=` | Miniatura da carta para a lista de resultados. |

As rotas `/api` respondem com `Access-Control-Allow-Origin: *`: o botão **Imprimir deck** do [Qual deck combina com você?](https://fernandobalbino.github.io/yugioh-qual-deck/) busca as cartas e as imagens HD daqui e monta o PDF no navegador da pessoa.

As imagens são servidas com cache de um ano na CDN da Vercel, então cada carta só é gerada uma vez. Ao mudar o visual do gerador, aumente `RENDER_VERSION` em `src/lib/card-image-url.ts`.

Partes principais:

- `src/services/card-renderer.service.ts`: gerador das cartas (camadas na ordem do YGOCarder, cores calibradas com as cartas do Emula).
- `src/services/render/hq-koori.ts` e `public/assets/hq/`: molduras, ícones, estrelas e setas Link HD (kooriookami ampliadas 4× e salvas em 2×, WebP sem perda).
- `downloadHdArt` em `src/services/image-cache.service.ts`: busca a arte ampliada no ygoproxies-hd-art (variável `HD_ART_URL` muda o endereço) e, sem ela, usa a do YGOPRODeck.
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
- **[YGOCarder](https://github.com/lauqerm/ygocarder)** (lauqerm) — fontes do gerador e molduras das cartas de Pêndulo, com templates de Grezar, 9558able, SlackerMagician e icycatelf.
- **[kooriookami/yugioh-card](https://github.com/kooriookami/yugioh-card)** (licença MIT, templates em alta resolução de 白羽幸鳥) — molduras, ícones, estrelas e setas Link das cartas geradas.
- **[Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN)** (Xintao Wang et al., licença BSD-3-Clause) — ampliou as molduras (modelo x4plus) e as artes (modelo x4plus-anime) numa GPU.

Projeto de fã, sem fins lucrativos e sem ligação com a Konami. Yu-Gi-Oh! é marca de Kazuki Takahashi / Konami. Proxies servem para jogar entre amigos e testar decks: não são válidas em torneios e não devem ser vendidas.
