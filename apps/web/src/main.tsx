import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { iniciarPwa } from "./pwa";
import "@fontsource/exo-2/latin-600.css";
import "@fontsource/exo-2/latin-700.css";
import "@fontsource/exo-2/latin-800-italic.css";
import "@fontsource-variable/inter/wght.css";
import "./visual/tokens.css";
import "./estilo.css";

iniciarPwa();

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
