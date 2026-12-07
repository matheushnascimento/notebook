// Entrada do editor em React (#9). A página chega do servidor com o editor de
// formulário, que funciona sem JavaScript. Quando a árvore carrega pela API, o
// React toma o lugar dele. Se algo falhar antes disso, o formulário fica.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

import { Editor } from "./Editor.jsx";
import { lerCaderno } from "../comum/api.js";
import { abrirDestino } from "../comum/Recolhe.jsx";

const raiz = document.getElementById("editor-app");
const id = Number(raiz?.dataset.caderno);

if (raiz && Number.isSafeInteger(id)) {
  lerCaderno(id)
    .then((caderno) => {
      const raizReact = createRoot(raiz);
      // flushSync: a tela já está desenhada quando abrirDestino procura o alvo.
      flushSync(() => raizReact.render(<Editor inicial={caderno} />));
      // Depois de desenhar: um link como "Editar esta sessão" abre o caminho até ela.
      abrirDestino();
    })
    .catch(() => {
      // Fica o editor de formulário, que não depende da API.
    });
}
