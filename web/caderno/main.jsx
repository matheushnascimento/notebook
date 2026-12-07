// Entrada da página do caderno em React (#18). A página chega do servidor com os
// formulários, que funcionam sem JavaScript. Quando a árvore carrega pela API, o
// React toma o lugar deles. Se algo falhar antes disso, os formulários ficam.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

import { Caderno } from "./Caderno.jsx";
import { lerCaderno } from "../comum/api.js";
import { abrirDestino } from "../comum/Recolhe.jsx";

const raiz = document.getElementById("caderno-app");
const id = Number(raiz?.dataset.caderno);

if (raiz && Number.isSafeInteger(id)) {
  // O aviso da importação vem do servidor, já no HTML; o React só o repete.
  const aviso = raiz.dataset.aviso ?? null;
  lerCaderno(id)
    .then((caderno) => {
      const raizReact = createRoot(raiz);
      // flushSync: a tela já está desenhada quando abrirDestino procura o alvo.
      flushSync(() => raizReact.render(<Caderno inicial={caderno} aviso={aviso} />));
      // Um link pra #d-<id> (o "concluir" da disciplina volta pra cá) abre a seção.
      abrirDestino();
    })
    .catch(() => {
      // Ficam os formulários, que não dependem da API.
    });
}
