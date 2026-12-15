/// <reference lib="webworker" />
// Monta o cenário da piscina fora da linha principal e devolve as imagens prontas (ImageBitmap).
import { passosCenario, type Cenario } from "./cenario";

// a mesma tela pode aparecer em mais de um lugar: vira um só ImageBitmap
const feitos = new Map<unknown, ImageBitmap>();
const bitmap = (c: unknown): ImageBitmap => {
  let b = feitos.get(c);
  if (!b) { b = (c as OffscreenCanvas).transferToImageBitmap(); feitos.set(c, b); }
  return b;
};

self.onmessage = (e: MessageEvent<{ leve: boolean }>) => {
  try {
    feitos.clear();
    const g = passosCenario(!!e.data?.leve);
    let r = g.next();
    while (!r.done) r = g.next();
    const c = r.value;
    const pronto = {
      ...c,
      fundo: bitmap(c.fundo), aguaBase: bitmap(c.aguaBase), reflexo: bitmap(c.reflexo), frente: bitmap(c.frente),
      causticas: c.causticas.map(bitmap),
      props: c.props.map((p) => ({ ...p, img: p.img instanceof OffscreenCanvas ? bitmap(p.img) : p.img })),
    };
    const levar: Transferable[] = [...new Set(feitos.values())];
    // as imagens chegam como ImageBitmap: a cena só as copia com drawImage, igual a um canvas
    (self as unknown as Worker).postMessage(pronto as unknown as Cenario, levar);
  } catch {
    (self as unknown as Worker).postMessage(null);
  }
};
