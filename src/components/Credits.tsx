const LINK = "font-black text-stone-800 underline decoration-stone-300 underline-offset-2 hover:decoration-stone-700";

export function Credits() {
  return (
    <footer className="mt-4 rounded-lg border border-stone-200 bg-white/70 p-4 text-xs leading-relaxed text-stone-600">
      <h2 className="mb-2 text-sm font-black uppercase tracking-normal text-stone-700">Créditos</h2>
      <ul className="grid gap-1.5">
        <li>
          Nova versão baseada no{" "}
          <a className={LINK} href="https://github.com/lucasfrag/yugioh-proxy" target="_blank" rel="noreferrer">
            Yu-Gi-Oh! Proxies
          </a>{" "}
          de{" "}
          <a className={LINK} href="https://github.com/lucasfrag" target="_blank" rel="noreferrer">
            Lucas (lucasfrag)
          </a>
          , usado com a permissão dele: cartas HD em português, impressão e importação de decks.
        </li>
        <li>
          Cartas HD em português criadas por{" "}
          <a className={LINK} href="https://www.youtube.com/watch?v=JqDxDtMwyME" target="_blank" rel="noreferrer">
            Emula Animes
          </a>{" "}
          e compartilhadas no blog{" "}
          <a className={LINK} href="https://cartascaseiras.blogspot.com/2021/04/cartas-de-yu-gi-oh-pt-br-para-imprimir.html" target="_blank" rel="noreferrer">
            Cartas Caseiras
          </a>
          . Achou um erro numa carta? Avise o criador nos comentários do blog.
        </li>
        <li>
          <a className={LINK} href="https://github.com/Ruancard" target="_blank" rel="noreferrer">
            Ruan Cardoso
          </a>
          , autor do{" "}
          <a className={LINK} href="https://www.proxymakerbrasil.com/" target="_blank" rel="noreferrer">
            Proxy Maker Brasil
          </a>
          , base do projeto do lucasfrag.
        </li>
        <li>
          Dados e artes:{" "}
          <a className={LINK} href="https://ygoprodeck.com/api-guide/" target="_blank" rel="noreferrer">
            YGOPRODeck
          </a>
          . Versos oficiais:{" "}
          <a className={LINK} href="https://yugipedia.com" target="_blank" rel="noreferrer">
            Yugipedia
          </a>
          .
        </li>
        <li>
          Nomes e textos em português: YGOPRODeck e banco de dados oficial da Konami. As cartas que a Konami nunca publicou em
          português usam uma tradução nossa, não oficial.
        </li>
        <li>
          Molduras HD das cartas geradas:{" "}
          <a className={LINK} href="https://github.com/kooriookami/yugioh-card" target="_blank" rel="noreferrer">
            kooriookami/yugioh-card
          </a>{" "}
          (MIT, templates de 白羽幸鳥). Molduras e artes ampliadas 4× com{" "}
          <a className={LINK} href="https://github.com/xinntao/Real-ESRGAN" target="_blank" rel="noreferrer">
            Real-ESRGAN
          </a>
          .
        </li>
        <li>
          Fontes das cartas geradas e molduras de Pêndulo:{" "}
          <a className={LINK} href="https://github.com/lauqerm/ygocarder" target="_blank" rel="noreferrer">
            YGOCarder
          </a>{" "}
          (lauqerm), com templates de Grezar, 9558able, SlackerMagician e icycatelf.
        </li>
      </ul>
      <p className="mt-3 border-t border-stone-200 pt-3 text-[0.7rem] text-stone-500">
        Projeto de fã, sem fins lucrativos e sem ligação com a Konami. Yu-Gi-Oh! é marca de Kazuki Takahashi / Konami. Proxies
        servem para jogar entre amigos e testar decks: não são válidas em torneios e não devem ser vendidas.
      </p>
    </footer>
  );
}
