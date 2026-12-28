"use client";

import { formatUsd } from "@trifecta/data";
import { ArrowDown, ArrowRight, ArrowUp, Check, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LOOK, niceName, pct } from "@/lib/country";
import type { Row } from "@/lib/types";

type Metric = "revenue" | "netIncome" | "netMargin" | "roe" | "debtRatio" | "realGrowth";
type Country = Row["country"];

const COLUMNS: readonly {
  key: Metric;
  label: string;
  hint: string;
  money: boolean;
  /** Only on wide screens; the sorted column always shows. */
  wide: boolean;
}[] = [
  { key: "revenue", label: "Ingresos", hint: "Ventas del año", money: true, wide: false },
  { key: "netIncome", label: "Utilidad", hint: "Utilidad neta", money: true, wide: true },
  { key: "netMargin", label: "Margen", hint: "Utilidad sobre ingresos", money: false, wide: true },
  { key: "roe", label: "ROE", hint: "Utilidad sobre patrimonio", money: false, wide: true },
  { key: "debtRatio", label: "Deuda", hint: "Pasivos sobre activos", money: false, wide: true },
  {
    key: "realGrowth",
    label: "Crec. real",
    hint: "Ventas por año, sin inflación",
    money: false,
    wide: true,
  },
];

/** The sixth column needs a wider screen than the others. */
const hidden = (key: Metric) =>
  key === "realGrowth" ? "hidden xl:table-cell" : "hidden lg:table-cell";

const PAGE = 30;
const MAX_COMPARE = 4;
const ALL: readonly Country[] = ["CO", "CL", "PE"];

function fold(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * A screener: filters on the left, every metric as a sortable column, a live
 * count, and a tray to compare up to four companies.
 */
export function Explorer({
  rows,
  sectors,
}: {
  rows: readonly Row[];
  sectors: readonly { key: string; label: string }[];
}) {
  const [countries, setCountries] = useState<ReadonlySet<Country>>(new Set(ALL));
  const [sector, setSector] = useState("all");
  const [sort, setSort] = useState<{ key: Metric; desc: boolean }>({ key: "revenue", desc: true });
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === "/" && target?.tagName !== "INPUT" && target?.tagName !== "TEXTAREA") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const ratioSort = !(COLUMNS.find((c) => c.key === sort.key)?.money ?? true);

  const list = useMemo(() => {
    const q = fold(query.trim());
    return rows
      .filter((r) => countries.has(r.country))
      .filter((r) => sector === "all" || r.sector === sector)
      .filter((r) => !q || fold(r.name).includes(q))
      .filter((r) => r[sort.key] !== null)
      .filter((r) => !ratioSort || r.sector !== "financial")
      .sort((a, b) => {
        const d = (b[sort.key] ?? 0) - (a[sort.key] ?? 0);
        return sort.desc ? d : -d;
      });
  }, [rows, countries, sector, query, sort, ratioSort]);

  const sectorCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (countries.has(r.country)) m.set(r.sector, (m.get(r.sector) ?? 0) + 1);
    return m;
  }, [rows, countries]);

  const top = Math.max(...list.map((r) => Math.abs(r[sort.key] ?? 0)), 1e-9);
  const pickedRows = picked.flatMap((id) => rows.filter((r) => r.id === id));

  function toggleCountry(c: Country) {
    const next = new Set(countries);
    if (next.has(c) && next.size > 1) next.delete(c);
    else next.add(c);
    setCountries(next);
    setLimit(PAGE);
  }

  function sortBy(key: Metric) {
    // Debt reads best ascending; everything else descending.
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "debtRatio" }));
    setLimit(PAGE);
  }

  function togglePick(id: string) {
    setPicked((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_COMPARE ? [...p, id] : p,
    );
  }

  const fmt = (key: Metric, v: number | null) => {
    if (v === null) return "—";
    return COLUMNS.find((c) => c.key === key)?.money ? formatUsd(v).replace("US$ ", "") : pct(v);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[15rem_1fr]">
      {/* Filters */}
      <aside className="min-w-0 space-y-4 lg:sticky lg:top-28 lg:self-start">
        <label className="relative block">
          <span className="sr-only">Buscar empresa</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-3" />
          <input
            ref={search}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Buscar empresa"
            className="h-10 w-full rounded-lg bg-panel pr-9 pl-9 text-sm ring-1 ring-line placeholder:text-fg-3 focus:ring-cl/60 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              aria-label="Borrar búsqueda"
              onClick={() => {
                setQuery("");
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-fg-3 hover:text-fg"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="num absolute top-1/2 right-2.5 -translate-y-1/2 rounded bg-panel-2 px-1.5 text-[11px] text-fg-3 ring-1 ring-line">
              /
            </kbd>
          )}
        </label>

        <fieldset className="rounded-xl bg-panel p-3 ring-1 ring-line">
          <legend className="label float-left mb-2 w-full px-1">Mercados</legend>
          <div className="clear-both grid grid-cols-3 gap-1 lg:grid-cols-1">
            {ALL.map((c) => {
              const on = countries.has(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    toggleCountry(c);
                  }}
                  className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition ${
                    on ? "bg-panel-2 text-fg" : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  <span
                    className={`grid h-4 w-4 place-items-center rounded-[4px] ring-1 ${
                      on ? `${LOOK[c].dot} ring-transparent` : "ring-line-2"
                    }`}
                  >
                    {on && <Check className="h-3 w-3 text-bg" strokeWidth={3} />}
                  </span>
                  {LOOK[c].name}
                  <span className="num ml-auto text-xs text-fg-3">
                    {rows.filter((r) => r.country === c).length}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="min-w-0 rounded-xl bg-panel p-3 ring-1 ring-line">
          <legend className="label float-left mb-2 w-full px-1">Sector</legend>
          <div className="clear-both flex gap-1 overflow-x-auto lg:grid lg:max-h-80 lg:overflow-y-auto">
            {[{ key: "all", label: "Todos" }, ...sectors].map((s) => {
              const on = sector === s.key;
              const n = s.key === "all" ? undefined : (sectorCounts.get(s.key) ?? 0);
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setSector(s.key);
                    setLimit(PAGE);
                  }}
                  className={`flex shrink-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition ${
                    on ? "bg-fg text-bg" : "text-fg-2 hover:bg-panel-2 hover:text-fg"
                  }`}
                >
                  <span className="truncate">{s.label}</span>
                  {n !== undefined && (
                    <span className={`num ml-auto text-xs ${on ? "text-bg/60" : "text-fg-3"}`}>
                      {n}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      </aside>

      {/* Results */}
      <div className="min-w-0 overflow-clip rounded-xl bg-panel ring-1 ring-line">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-sm">
            <span className="num text-fg">{list.length}</span>{" "}
            <span className="text-fg-3">empresas</span>
          </p>
          <p className="label">
            {ratioSort ? "Sin bancos ni aseguradoras en ratios · " : ""}Montos en US$
          </p>
        </div>

        <table className="w-full table-fixed text-sm">
          <thead className="sticky top-[5.5rem] z-10 bg-panel/95 backdrop-blur">
            <tr className="border-b border-line">
              <th className="w-10 px-2 py-2.5 text-right font-normal sm:w-12">
                <span className="label">#</span>
              </th>
              <th className="px-3 py-2.5 text-left font-normal">
                <span className="label">Empresa</span>
              </th>
              {COLUMNS.map((c) => {
                const active = sort.key === c.key;
                return (
                  <th
                    key={c.key}
                    aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
                    className={`w-24 px-2 py-1.5 text-right font-normal sm:w-28 ${
                      c.wide && !active ? hidden(c.key) : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        sortBy(c.key);
                      }}
                      title={c.hint}
                      className={`label inline-flex items-center gap-1 rounded px-1.5 py-1 transition hover:bg-panel-2 hover:text-fg ${
                        active ? "!text-fg" : ""
                      }`}
                    >
                      {c.label}
                      {active &&
                        (sort.desc ? (
                          <ArrowDown className="h-3 w-3" />
                        ) : (
                          <ArrowUp className="h-3 w-3" />
                        ))}
                    </button>
                  </th>
                );
              })}
              <th className="w-11 px-2 sm:w-12">
                <span className="sr-only">Comparar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((r, i) => {
              const on = picked.includes(r.id);
              return (
                <tr
                  key={r.id}
                  className={`group border-b border-line/60 transition last:border-b-0 hover:bg-panel-2 ${
                    on ? "bg-panel-2" : ""
                  }`}
                >
                  <td className="num px-2 py-2.5 text-right text-xs text-fg-3">{i + 1}</td>
                  <td className="px-3 py-2.5">
                    <Link href={`/empresa/${r.id}`} className="flex min-w-0 items-center gap-2.5">
                      <span className={`h-6 w-1 shrink-0 rounded-full ${LOOK[r.country].dot}`} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium group-hover:underline group-hover:decoration-fg-4 group-hover:underline-offset-4">
                          {niceName(r.name)}
                        </span>
                        <span className="block truncate text-xs text-fg-3">
                          {LOOK[r.country].code} · {r.sectorLabel}
                        </span>
                      </span>
                    </Link>
                  </td>
                  {COLUMNS.map((c) => {
                    const v = r[c.key];
                    const active = sort.key === c.key;
                    return (
                      <td
                        key={c.key}
                        className={`px-2 py-2.5 text-right ${c.wide && !active ? hidden(c.key) : ""}`}
                      >
                        <span
                          className={`num block text-[13px] ${
                            v !== null && v < 0 ? "text-down" : active ? "text-fg" : "text-fg-2"
                          }`}
                        >
                          {fmt(c.key, v)}
                        </span>
                        {active && v !== null && (
                          <span className="mt-1 ml-auto block h-[3px] w-full max-w-20 overflow-hidden rounded-full bg-fg-4">
                            <span
                              className={`block h-full rounded-full ${v < 0 ? "bg-down" : LOOK[r.country].dot}`}
                              style={{
                                width: `${String(Math.max((Math.abs(v) / top) * 100, 3))}%`,
                              }}
                            />
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-2 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        togglePick(r.id);
                      }}
                      aria-pressed={on}
                      aria-label={on ? `Quitar ${r.name} de la comparación` : `Comparar ${r.name}`}
                      disabled={!on && picked.length >= MAX_COMPARE}
                      className={`grid h-7 w-7 place-items-center rounded-md ring-1 transition disabled:opacity-25 ${
                        on
                          ? "bg-fg text-bg ring-fg"
                          : "text-fg-3 ring-line group-hover:ring-line-2 hover:text-fg"
                      }`}
                    >
                      {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && (
          <p className="px-5 py-14 text-center text-sm text-fg-3">
            Nada con esos filtros. Prueba otro sector o borra la búsqueda.
          </p>
        )}
        {list.length > limit && (
          <button
            type="button"
            onClick={() => {
              setLimit((l) => l + PAGE);
            }}
            className="w-full border-t border-line py-3 text-sm text-fg-2 hover:bg-panel-2 hover:text-fg"
          >
            Mostrar {Math.min(PAGE, list.length - limit)} más
          </button>
        )}
      </div>

      {/* Compare tray */}
      <div
        className={`fixed inset-x-0 bottom-4 z-40 px-4 transition duration-300 ${
          picked.length
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-6 opacity-0"
        }`}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-xl bg-panel-3/95 p-2 pl-3 shadow-2xl ring-1 ring-line-2 backdrop-blur-xl">
          <span className="label hidden sm:block">Comparar</span>
          <div className="flex min-w-0 grow flex-wrap items-center gap-1.5">
            {pickedRows.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  togglePick(r.id);
                }}
                className="inline-flex max-w-48 items-center gap-1.5 rounded-md bg-bg/60 py-1 pr-2 pl-2 text-sm ring-1 ring-line hover:ring-line-2"
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${LOOK[r.country].dot}`} />
                <span className="truncate">{niceName(r.name)}</span>
                <X className="h-3 w-3 shrink-0 text-fg-3" />
              </button>
            ))}
            {picked.length < 2 && <span className="text-sm text-fg-3">Elige una más</span>}
          </div>
          <Link
            href={`/comparar?ids=${picked.join(",")}`}
            aria-disabled={picked.length < 2}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-fg px-3.5 text-sm font-medium text-bg ${
              picked.length < 2 ? "pointer-events-none opacity-30" : "hover:bg-fg/90"
            }`}
          >
            Comparar <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
