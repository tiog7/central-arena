import { useEffect, useState } from "react";
import { api } from "../api";

type Status = { fonte: string; ultimaLeituraOk: string | null; minutosDesdeOk: number | null; itens: number; alerta: string | null };
const NOMES: Record<string, string> = { aulas: "Agenda e aulas", acessos: "Acessos de hoje", mensalidades: "Mensalidades", estoque: "Estoque" };

export function Piscina() {
  const [status, setStatus] = useState<Status[] | null>(null);
  useEffect(() => {
    const carregar = () => api<Status[]>("/nextfit/status").then((r) => setStatus(Array.isArray(r) ? r : [])).catch(() => {});
    carregar();
    const t = setInterval(carregar, 60_000);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      <h1>Piscina ao vivo</h1>
      <div className="cartao">
        <p>A piscina animada, com os alunos da aula atual e quem chegou mais cedo, chega na fase 3.</p>
      </div>
      <h2>Leitura do Next Fit</h2>
      <div className="grade">
        {(status ?? []).map((s) => (
          <div className="cartao" key={s.fonte}>
            <strong>{NOMES[s.fonte] ?? s.fonte}</strong>
            {s.alerta ? <div className="erro" style={{ marginTop: 8 }}>{s.alerta}</div> : (
              <p className="suave" style={{ margin: "6px 0 0" }}>{s.itens} registros · lido há {s.minutosDesdeOk} min</p>
            )}
          </div>
        ))}
        {status === null && <p className="suave">Aguardando leitura.</p>}
      </div>
    </>
  );
}
