// Seção recolhível (#25): o mesmo <details class="recolhe"> do HTML do
// servidor, com a escolha de abrir ou recolher lembrada no navegador.
//
// A escolha fica no localStorage, por chave ("caderno:d-12", "editor:s-5"). É
// só conforto de quem está vendo: sem acesso ao armazenamento (janela anônima,
// bloqueio), vale o padrão de cada seção, e nada quebra.
import { useEffect, useState } from "react";

const PREFIXO = "notebook:recolhe:";
const EVENTO = "notebook:recolher-tudo";

function lido(chave) {
  try {
    const valor = window.localStorage.getItem(PREFIXO + chave);
    return valor === "1" ? true : valor === "0" ? false : null;
  } catch {
    return null;
  }
}

function guardar(chave, aberto) {
  try {
    window.localStorage.setItem(PREFIXO + chave, aberto ? "1" : "0");
  } catch {
    // Sem armazenamento: a escolha vale só até recarregar.
  }
}

// Abre ou recolhe de uma vez todas as seções cuja chave começa com `prefixo`.
export function recolherTudo(prefixo, aberto) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { prefixo, aberto } }));
}

// Abre as seções em volta do elemento do #fragmento da URL, pra um link como
// "Editar esta sessão" não cair numa seção recolhida.
export function abrirDestino() {
  const id = decodeURIComponent(window.location.hash.slice(1));
  const alvo = id && document.getElementById(id);
  if (!alvo) return;
  for (let d = alvo.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
  alvo.scrollIntoView({ block: "start" });
}

export function Recolhe({ chave, padrao = true, sub = false, resumo, children }) {
  const [aberto, setAberto] = useState(() => lido(chave) ?? padrao);

  useEffect(() => {
    const ouvir = (e) => {
      if (!chave.startsWith(e.detail.prefixo)) return;
      setAberto(e.detail.aberto);
      guardar(chave, e.detail.aberto);
    };
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  }, [chave]);

  return (
    <details
      className={sub ? "recolhe sub" : "recolhe"}
      data-recolhe={chave}
      open={aberto}
      onToggle={(e) => {
        // O toggle também dispara quando o próprio React muda o open: só a
        // mudança feita pela pessoa (ou por abrirDestino) é guardada.
        const agora = e.currentTarget.open;
        if (agora === aberto) return;
        setAberto(agora);
        guardar(chave, agora);
      }}
    >
      <summary>{resumo}</summary>
      {children}
    </details>
  );
}

// Os dois botões de abrir e recolher tudo, que só existem com JavaScript.
export function RecolherTudo({ prefixo }) {
  return (
    <span className="em-lote recolher-tudo">
      <button type="button" className="secundario" onClick={() => recolherTudo(prefixo, false)}>
        Recolher tudo
      </button>
      <button type="button" className="secundario" onClick={() => recolherTudo(prefixo, true)}>
        Abrir tudo
      </button>
    </span>
  );
}
