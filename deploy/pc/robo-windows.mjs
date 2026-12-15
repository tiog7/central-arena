// Liga o robô do Next Fit no Windows sem mudar o código dele (workers/nextfit continua igual e só lê).
// O index.ts só começa quando `import.meta.url === "file://" + process.argv[1]`. No Windows o primeiro vem
// como "file:///C:/..." e o segundo como "C:\...", então ele nunca começava. Aqui o argv[1] vai no formato
// que a comparação espera, e o index.ts é carregado do jeito normal.
import { fileURLToPath, pathToFileURL } from "node:url";

const indice = fileURLToPath(new URL("../../workers/nextfit/src/index.ts", import.meta.url));
const url = pathToFileURL(indice).href; // file:///C:/central-arena/workers/nextfit/src/index.ts
process.argv[1] = url.slice("file://".length);
await import(url);
