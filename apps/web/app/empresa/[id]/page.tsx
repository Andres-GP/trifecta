import { COUNTRIES, SECTORS, formatMoney, formatUsd, type Company } from "@trifecta/data";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RATIO_ROWS, ratioOf } from "@/components/metric-rows";
import { TrackRecord } from "@/components/track-record";
import { LOOK, niceName, pct } from "@/lib/country";
import { DATA, byId, sectorMedian } from "@/lib/data";

interface Props {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return DATA.companies.map((c) => ({ id: c.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = byId((await params).id);
  if (!c) return { title: "Empresa no encontrada · Trifecta" };
  return {
    title: `${niceName(c.name)} · Trifecta`,
    description: `Ingresos, utilidad y deuda de ${niceName(c.name)} (${COUNTRIES[c.country].name}) en dólares, comparada con su sector en Colombia, Chile y Perú.`,
  };
}

const SCOPE = { consolidated: "consolidado", separate: "separado", individual: "individual" };

function fmtRatio(k: string, v: number | null) {
  if (v === null) return "—";
  return k === "currentRatio"
    ? `${v.toLocaleString("es-CO", { maximumFractionDigits: 2 })}×`
    : pct(v);
}

export default async function CompanyPage({ params }: Props) {
  const c = byId((await params).id);
  if (!c) notFound();
  const look = LOOK[c.country];
  const local = c.currency !== "USD";

  const peers = (["CO", "CL", "PE"] as const)
    .filter((k) => k !== c.country)
    .map((k) => ({
      country: k,
      list: DATA.companies
        .filter((p) => p.country === k && p.sector === c.sector)
        .sort((a, b) => (b.usd.revenue ?? 0) - (a.usd.revenue ?? 0))
        .slice(0, 3),
    }));
  const peerIds = [c.id, ...peers.flatMap((p) => p.list.slice(0, 1).map((x) => x.id))];

  const kpis: readonly [string, keyof Company["figures"]][] = [
    ["Ingresos", "revenue"],
    ["Utilidad neta", "netIncome"],
    ["Activos", "totalAssets"],
    ["Patrimonio", "equity"],
  ];

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8">
      <Link
        href="/#tabla"
        className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" /> Volver a la tabla
      </Link>

      <header className="relative mt-6 overflow-hidden rounded-xl bg-panel p-6 ring-1 ring-line sm:p-8">
        <span className={`absolute inset-y-0 left-0 w-1.5 ${look.dot}`} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${look.tint}`}>
            <span className={`h-2 w-2 rounded-full ${look.dot}`} />
            {look.name}
          </span>
          <span className="rounded-full bg-bg-2 px-3 py-1 text-fg-2">{SECTORS[c.sector]}</span>
          <span className="rounded-full bg-bg-2 px-3 py-1 text-fg-2">
            Estados {SCOPE[c.source.scope]} {c.year}
          </span>
        </div>
        <h1 className="mt-4 text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
          {niceName(c.name)}
        </h1>
        <p className="mt-3 text-fg-2">
          {c.activity ? `${c.activity}. ` : ""}Reporta en {c.currency} a {c.source.regulator}.
          Identificación tributaria {c.taxId}.
        </p>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(([label, k]) => {
          const usd = c.usd[k];
          return (
            <div key={k} className="rounded-xl bg-panel p-5 ring-1 ring-line">
              <p className="label">{label}</p>
              <p
                className={`num mt-1 text-2xl font-semibold ${usd !== undefined && usd < 0 ? "text-down" : ""}`}
              >
                {formatUsd(usd)}
              </p>
              {local && (
                <p className="num mt-1 text-xs text-fg-3">
                  {formatMoney(c.figures[k], c.currency)}
                </p>
              )}
            </div>
          );
        })}
      </section>

      <TrackRecord c={c} />

      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight">Contra su sector</h2>
        <p className="mt-1 text-fg-2">
          La mediana de {SECTORS[c.sector].toLowerCase()} en los tres países y solo en {look.name}.
        </p>
        <div className="mt-5 overflow-x-auto rounded-xl bg-panel ring-1 ring-line">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-fg-3">
              <tr className="border-b border-line">
                <th className="px-5 py-3 font-normal">Indicador</th>
                <th className="px-5 py-3 text-right font-medium text-fg">Esta empresa</th>
                <th className="px-5 py-3 text-right font-normal">Sector, 3 países</th>
                <th className="px-5 py-3 text-right font-normal">Sector, {look.name}</th>
              </tr>
            </thead>
            <tbody>
              {RATIO_ROWS.map((r) => {
                const mine = ratioOf(c, r.key);
                const all = sectorMedian(c.sector, r.key);
                const home = sectorMedian(c.sector, r.key, c.country);
                const ahead =
                  mine !== null && all !== null && (r.better === "high" ? mine > all : mine < all);
                return (
                  <tr key={r.key} className="border-b border-line last:border-b-0">
                    <td className="px-5 py-3.5">
                      <span className="font-medium">{r.label}</span>
                      <span className="block text-xs text-fg-3">{r.hint}</span>
                    </td>
                    <td className="num px-5 py-3.5 text-right text-base font-semibold">
                      {fmtRatio(r.key, mine)}
                      {mine !== null && all !== null && (
                        <span
                          className={`ml-2 inline-block h-2 w-2 rounded-full ${ahead ? "bg-up" : "bg-fg-4"}`}
                          title={ahead ? "Mejor que la mediana" : "Igual o peor que la mediana"}
                        />
                      )}
                    </td>
                    <td className="num px-5 py-3.5 text-right text-fg-2">{fmtRatio(r.key, all)}</td>
                    <td className="num px-5 py-3.5 text-right text-fg-2">
                      {fmtRatio(r.key, home)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-fg-3">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-up" /> mejor que la mediana de
          los tres países.
        </p>
      </section>

      <section className="mt-12">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Sus pares al lado</h2>
            <p className="mt-1 text-fg-2">
              Las más grandes del mismo sector en los otros dos países.
            </p>
          </div>
          {peerIds.length > 1 && (
            <Link
              href={`/comparar?ids=${peerIds.join(",")}`}
              className="inline-flex h-10 items-center gap-1.5 self-start rounded-lg bg-fg px-4 text-sm font-medium text-bg hover:bg-fg/90"
            >
              Comparar con la primera de cada país <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {peers.map((p) => (
            <div key={p.country} className="rounded-xl bg-panel p-5 ring-1 ring-line">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className={`h-2.5 w-2.5 rounded-full ${LOOK[p.country].dot}`} />
                {LOOK[p.country].name}
              </p>
              {p.list.length === 0 ? (
                <p className="mt-3 text-sm text-fg-3">
                  No tenemos empresas de este sector en {LOOK[p.country].name} todavía.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-line">
                  {p.list.map((x) => (
                    <li key={x.id}>
                      <Link
                        href={`/empresa/${x.id}`}
                        className="flex items-center justify-between gap-3 py-2.5 hover:text-fg"
                      >
                        <span className="truncate">{niceName(x.name)}</span>
                        <span className="num shrink-0 text-sm text-fg-3">
                          {formatUsd(x.usd.revenue)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      <p className="mt-12 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-5 text-xs text-fg-3">
        Fuente: {c.source.regulator}, {c.source.filing}.
        <a
          href={c.source.url}
          rel="noreferrer"
          className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-fg"
        >
          Ver el original <ExternalLink className="h-3 w-3" />
        </a>
      </p>
    </main>
  );
}
