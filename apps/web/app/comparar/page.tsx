import { SECTORS, formatUsd, type Company, type FigureName } from "@trifecta/data";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { RATIO_ROWS, ratioOf } from "@/components/metric-rows";
import { LOOK, niceName, pct, signed } from "@/lib/country";
import { byId } from "@/lib/data";
import { track } from "@/lib/history";

export const metadata: Metadata = { title: "Comparar empresas · Trifecta" };

interface Props {
  searchParams: Promise<{ ids?: string | string[] }>;
}

const MONEY: readonly [string, FigureName][] = [
  ["Ingresos", "revenue"],
  ["Utilidad neta", "netIncome"],
  ["Activos", "totalAssets"],
  ["Pasivos", "totalLiabilities"],
  ["Patrimonio", "equity"],
  ["Caja", "cash"],
];

export default async function ComparePage({ searchParams }: Props) {
  // A repeated parameter arrives as an array.
  const asked = [(await searchParams).ids ?? ""].flat().join(",").split(",");
  const ids = [...new Set(asked.map((id) => id.trim()))].slice(0, 4);
  const list = ids.flatMap((id) => {
    const c = byId(id);
    return c ? [c] : [];
  });

  if (list.length < 2) {
    return (
      <main className="mx-auto max-w-xl px-5 pt-24 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Elige al menos dos empresas</h1>
        <p className="mt-3 text-fg-2">
          En la tabla, marca con el <b>+</b> las que quieras poner lado a lado. Hasta cuatro.
        </p>
        <Link
          href="/#tabla"
          className="mt-8 inline-flex h-11 items-center rounded-lg bg-fg px-5 font-medium text-bg"
        >
          Ir a la tabla
        </Link>
      </main>
    );
  }

  const cols = `minmax(9rem,1fr) repeat(${String(list.length)}, minmax(9rem,1fr))`;

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8">
      <Link
        href="/#tabla"
        className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" /> Cambiar empresas
      </Link>
      <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-5xl">Lado a lado</h1>
      <p className="mt-2 text-fg-2">Todo en dólares, con la misma regla de conversión.</p>

      <div className="mt-8 overflow-x-auto rounded-xl bg-panel ring-1 ring-line">
        <div className="min-w-[640px]">
          <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
            <div />
            {list.map((c) => (
              <Link
                key={c.id}
                href={`/empresa/${c.id}`}
                className="relative block px-4 pt-8 pb-4 hover:bg-panel-2"
              >
                <span
                  className={`absolute top-4 left-4 h-1 w-10 rounded-full ${LOOK[c.country].dot}`}
                />
                <span className="block leading-snug font-semibold">{niceName(c.name)}</span>
                <span className="mt-1 block text-xs text-fg-3">
                  {LOOK[c.country].name} · {SECTORS[c.sector]}
                </span>
              </Link>
            ))}
          </div>
          <Group title="Tamaño" cols={cols}>
            {MONEY.map(([label, k]) => (
              <Line
                key={k}
                label={label}
                cols={cols}
                list={list}
                value={(c) => c.usd[k] ?? null}
                format={(v) => formatUsd(v)}
                better="high"
                bars
              />
            ))}
          </Group>
          <Group title="Rentabilidad y deuda" cols={cols}>
            {RATIO_ROWS.map((r) => (
              <Line
                key={r.key}
                label={r.label}
                hint={r.hint}
                cols={cols}
                list={list}
                value={(c) => ratioOf(c, r.key)}
                format={(v) =>
                  r.key === "currentRatio"
                    ? `${v.toLocaleString("es-CO", { maximumFractionDigits: 2 })}×`
                    : pct(v)
                }
                better={r.better}
              />
            ))}
          </Group>
          <Group title="Historia" cols={cols}>
            <Line
              label="Crecimiento real"
              hint="Ventas por año, sin inflación"
              cols={cols}
              list={list}
              value={(c) => track(c.id).growth?.real ?? null}
              format={signed}
              better="high"
            />
            <Line
              label="Preguntas buenas"
              hint="De seis, en la ficha de cada una"
              cols={cols}
              list={list}
              value={(c) => track(c.id).passed}
              format={(v) => `${String(v)} de 6`}
              better="high"
            />
          </Group>
        </div>
      </div>
      <p className="mt-3 text-xs text-fg-3">
        En negrita, la mejor de la fila. Para deuda, la mejor es la más baja.
      </p>
    </main>
  );
}

function Group({ title, cols: c, children }: { title: string; cols: string; children: ReactNode }) {
  return (
    <div>
      <div className="grid bg-bg-2 px-4 py-2 label" style={{ gridTemplateColumns: c }}>
        {title}
      </div>
      {children}
    </div>
  );
}

function Line({
  label,
  hint,
  cols: c,
  list: l,
  value,
  format,
  better,
  bars = false,
}: {
  label: string;
  hint?: string;
  cols: string;
  list: readonly Company[];
  value: (c: Company) => number | null;
  format: (v: number) => string;
  better: "high" | "low";
  bars?: boolean;
}) {
  const values = l.map(value);
  const top = best(values, better);
  const max = Math.max(...values.map((v) => Math.abs(v ?? 0)), 1e-9);
  return (
    <div className="grid items-center border-t border-line" style={{ gridTemplateColumns: c }}>
      <div className="px-4 py-3">
        <p className="text-sm">{label}</p>
        {hint && <p className="text-xs text-fg-3">{hint}</p>}
      </div>
      {l.map((co, i) => {
        const v = values[i] ?? null;
        return (
          <div key={co.id} className="px-4 py-3">
            <p
              className={`num text-sm ${v === top ? "font-bold" : "text-fg-2"} ${v !== null && v < 0 ? "text-down" : ""}`}
            >
              {v === null ? "—" : format(v)}
            </p>
            {bars && v !== null && (
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-fg-4">
                <div
                  className={`h-full rounded-full ${LOOK[co.country].dot}`}
                  style={{ width: `${String(Math.max((Math.abs(v) / max) * 100, 2))}%` }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function best(values: readonly (number | null)[], better: "high" | "low") {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 2) return null;
  return better === "high" ? Math.max(...v) : Math.min(...v);
}
