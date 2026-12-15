/** Estilo do mapa: a maquete 3D (padrão) ou a pixel art clássica. Fica guardado no aparelho. */
export type EstiloMapa = "maquete" | "pixel";
export const lerEstiloMapa = (): EstiloMapa => { try { return localStorage.getItem("arena-mapa") === "pixel" ? "pixel" : "maquete"; } catch { return "maquete"; } };
export const gravarEstiloMapa = (e: EstiloMapa) => { try { localStorage.setItem("arena-mapa", e); window.dispatchEvent(new Event("arena-mapa")); } catch { /* modo privado */ } };
