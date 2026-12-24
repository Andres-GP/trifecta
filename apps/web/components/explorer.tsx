"use client";

import { formatUsd } from "@trifecta/data";
import { ArrowRight, Check, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LOOK, niceName, pct } from "@/lib/country";
import type { Row } from "@/lib/types";

type Metric = "revenue" | "netIncome" | "totalAssets" | "netMargin" | "roe" | "debtRatio";

const METRICS: readonly { key: Metric; label: string; hint: string; money: boolean }[] = [
  { key: "revenue", label: "Ingresos", hint: "Ventas del año, en dólares", money: true },
  { key: "netIncome", label: "Utilidad", hint: "Lo que quedó después de todo", money: true },
  { key: "totalAssets", label: "Activos", hint: "Tamaño del balance", money: true },
  { key: "netMargin", label: "Margen", hint: "Utilidad sobre ingresos", money: false },
  { key: "roe", label: "ROE", hint: "Utilidad sobre patrimonio", money: false },
  {
    key: "debtRatio",
    label: "Deuda",
    hint: "Pasivos sobre activos. Menos es más holgado",
    money: false,
  },
];

const PAGE = 25;
const MAX_COMPARE = 4;

function fold(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The ranking table: filter by country and sector, sort by one metric, pick up to four to compare. */
export function Explorer({
  rows,
  sectors,
}: {
  rows: readonly Row[];
  sectors: readonly { key: string; label: string }[];
}) {
  const [countries, setCountries] = useState<ReadonlySet<Row["country"]>>(
    new Set(["CO", "CL", "PE"]),
  );
  const [sector, setSector] = useState("all");
  const [metric, setMetric] = useState<Metric>("revenue");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<readonly string[]>([]);

  const spec = METRICS.find((m) => m.key === metric) ?? METRICS[0];
  const lowerIsBetter = metric === "debtRatio";

  const list = useMemo(() => {
    const q = fold(query.trim());
    return rows
      .filter((r) => countries.has(r.country))
      .filter((r) => sector === "all" || r.sector === sector)
      .filter((r) => !q || fold(r.name).includes(q))
      .filter((r) => r[metric] !== null)
      .filter((r) => (spec?.money ? true : r.sector !== "financial"))
      .sort((a, b) => {
        const d = (b[metric] ?? 0) - (a[metric] ?? 0);
        return lowerIsBetter ? -d : d;
      });
  }, [rows, countries, sector, query, metric, spec, lowerIsBetter]);

  const top = Math.max(...list.map((r) => Math.abs(r[metric] ?? 0)), 1e-9);
  const pickedRows = picked.flatMap((id) => rows.filter((r) => r.id === id));

  function toggleCountry(c: Row["country"]) {
    const next = new Set(countries);
    if (next.has(c) && next.size > 1) next.delete(c);
    else next.add(c);
    setCountries(next);
    setLimit(PAGE);
  }

  function togglePick(id: string) {
    setPicked((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_COMPARE ? [...p, id] : p,
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Países">
          {(["CO", "CL", "PE"] as const).map((c) => {
            const on = countries.has(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  toggleCountry(c);
                }}
                className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 transition ${
                  on
                    ? "bg-surface ring-ink/70"
                    : "bg-transparent text-ink-3 ring-line hover:ring-ink-4"
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${on ? LOOK[c].dot : "bg-ink-4"}`} />
                {LOOK[c].name}
                <span className="tabular text-ink-3">
                  {rows.filter((r) => r.country === c).length}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative">
            <span className="sr-only">Buscar empresa</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
              placeholder="Buscar por nombre"
              className="h-10 w-full rounded-full bg-surface pr-9 pl-10 text-sm ring-1 ring-line placeholder:text-ink-3 focus:ring-2 focus:ring-ink focus:outline-none sm:w-56"
            />
            {query && (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => {
                  setQuery("");
                }}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-ink-3 hover:bg-ink/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
          <select
            value={sector}
            onChange={(e) => {
              setSector(e.target.value);
              setLimit(PAGE);
            }}
            aria-label="Sector"
            className="h-10 rounded-full bg-surface px-4 text-sm ring-1 ring-line focus:ring-2 focus:ring-ink focus:outline-none"
          >
            <option value="all">Todos los sectores</option>
            {sectors.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-card)] ring-1 ring-line">
        <div className="flex gap-1 overflow-x-auto border-b border-line p-1.5" role="tablist">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={metric === m.key}
              title={m.hint}
              onClick={() => {
                setMetric(m.key);
                setLimit(PAGE);
              }}
              className={`shrink-0 rounded-xl px-4 py-2 text-sm transition ${
                metric === m.key ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/5"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="border-b border-line px-5 py-2.5 text-xs text-ink-3">
          {spec?.hint}
          {!spec?.money && ". Sin bancos ni aseguradoras: sus balances no se comparan así."}
          {" · "}
          {list.length} empresas
        </p>

        <ol>
          {list.slice(0, limit).map((r, i) => {
            const v = r[metric] ?? 0;
            const on = picked.includes(r.id);
            return (
              <li
                key={r.id}
                className="group grid grid-cols-[2.25rem_1fr_auto] items-center gap-3 border-b border-line px-3 py-3 last:border-b-0 hover:bg-paper/60 sm:grid-cols-[2.5rem_1fr_11rem_auto] sm:px-5"
              >
                <span className="tabular text-right text-sm text-ink-3">{i + 1}</span>
                <div className="min-w-0">
                  <Link
                    href={`/empresa/${r.id}`}
                    className="block truncate font-medium decoration-ink-4 underline-offset-4 hover:underline"
                  >
                    {niceName(r.name)}
                  </Link>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-ink-3">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${LOOK[r.country].dot}`} />
                    {LOOK[r.country].name} · {r.sectorLabel}
                  </p>
                </div>
                <div className="hidden sm:block">
                  <div className="h-1.5 overflow-hidden rounded-full bg-paper-2">
                    <div
                      className={`h-full rounded-full ${v < 0 ? "bg-bad" : LOOK[r.country].dot}`}
                      style={{ width: `${String(Math.max((Math.abs(v) / top) * 100, 1.5))}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`tabular w-24 text-right text-sm font-medium sm:w-28 ${v < 0 ? "text-bad" : ""}`}
                  >
                    {spec?.money ? formatUsd(v) : pct(v)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      togglePick(r.id);
                    }}
                    aria-pressed={on}
                    aria-label={on ? `Quitar ${r.name} de la comparación` : `Comparar ${r.name}`}
                    disabled={!on && picked.length >= MAX_COMPARE}
                    className={`grid h-7 w-7 place-items-center rounded-full ring-1 transition disabled:opacity-30 ${
                      on
                        ? "bg-ink text-paper ring-ink"
                        : "text-ink-3 ring-line hover:text-ink hover:ring-ink/50"
                    }`}
                  >
                    {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </li>
            );
          })}
          {list.length === 0 && (
            <li className="px-5 py-12 text-center text-sm text-ink-3">
              Nada con esos filtros. Prueba con otro sector o quita la búsqueda.
            </li>
          )}
        </ol>
        {list.length > limit && (
          <button
            type="button"
            onClick={() => {
              setLimit((l) => l + PAGE);
            }}
            className="w-full border-t border-line py-3.5 text-sm font-medium text-ink-2 hover:bg-paper/60 hover:text-ink"
          >
            Ver {Math.min(PAGE, list.length - limit)} más
          </button>
        )}
      </div>

      <div
        className={`fixed inset-x-0 bottom-4 z-40 px-4 transition duration-300 ${
          picked.length
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-6 opacity-0"
        }`}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl bg-ink p-2 pl-4 text-paper shadow-2xl">
          <div className="flex min-w-0 grow flex-wrap items-center gap-1.5">
            {pickedRows.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  togglePick(r.id);
                }}
                className="inline-flex max-w-48 items-center gap-1.5 rounded-full bg-paper/10 py-1 pr-2 pl-2.5 text-sm hover:bg-paper/20"
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${LOOK[r.country].dot}`} />
                <span className="truncate">{niceName(r.name)}</span>
                <X className="h-3 w-3 shrink-0 opacity-60" />
              </button>
            ))}
            {picked.length < 2 && (
              <span className="text-sm text-paper/60">Elige al menos una más</span>
            )}
          </div>
          <Link
            href={`/comparar?ids=${picked.join(",")}`}
            aria-disabled={picked.length < 2}
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-paper px-4 text-sm font-medium text-ink ${
              picked.length < 2 ? "pointer-events-none opacity-40" : "hover:bg-paper/90"
            }`}
          >
            Comparar <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
