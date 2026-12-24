import { SECTORS, formatUsd, type Sector } from "@trifecta/data";
import { ArrowDown, ArrowRight } from "lucide-react";
import Link from "next/link";
import { Analyst } from "@/components/analyst";
import { Explorer } from "@/components/explorer";
import { Towers } from "@/components/towers";
import { LOOK, niceName, pct } from "@/lib/country";
import { DATA, countryStats, toRow } from "@/lib/data";

const SUGGESTIONS = [
  "¿Cuáles son las 5 empresas con más ingresos de los tres países?",
  "¿Qué minera tiene mejor margen, la de Chile o la de Perú?",
  "Compara a Cencosud en Chile con Cencosud Colombia",
] as const;

const fmtRate = (n: number, d = 2) =>
  n.toLocaleString("es-CO", { minimumFractionDigits: d, maximumFractionDigits: d });

export default function Home() {
  const rows = DATA.companies.map(toRow);
  const stats = (["CO", "CL", "PE"] as const).map(countryStats);
  const total = rows.reduce((s, r) => s + (r.revenue ?? 0), 0);
  const used = new Set(rows.map((r) => r.sector));
  const sectors = (Object.keys(SECTORS) as Sector[])
    .filter((k) => used.has(k))
    .map((k) => ({ key: k, label: SECTORS[k] }));
  const towers = rows.flatMap((r) =>
    r.revenue && r.sector !== "financial" ? [{ country: r.country, value: r.revenue }] : [],
  );

  return (
    <main>
      <section className="mx-auto grid max-w-6xl gap-10 px-5 pt-12 pb-16 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:items-center">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-sm ring-1 ring-line">
            <span className="flex gap-1">
              <span className="h-2 w-2 rounded-full bg-co" />
              <span className="h-2 w-2 rounded-full bg-cl" />
              <span className="h-2 w-2 rounded-full bg-pe" />
            </span>
            Estados financieros de {DATA.year}, ya en dólares
          </p>
          <h1 className="mt-6 text-[2.75rem] leading-[1.02] font-bold tracking-tight sm:text-6xl">
            Tres mercados,
            <br />
            una sola tabla.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            Colombia, Chile y Perú publican las cuentas de sus empresas, pero cada uno a su manera,
            en su moneda y en su formato. Aquí están las {rows.length} más grandes, pasadas a
            dólares con la misma regla, para que puedas ponerlas lado a lado.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="#tabla"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-ink px-5 font-medium text-paper hover:bg-ink/85"
            >
              Ver la tabla <ArrowDown className="h-4 w-4" />
            </Link>
            <Link
              href="/comparar?ids=cl-90749000,co-900017447,pe-20100128056"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-surface px-5 font-medium ring-1 ring-line hover:ring-ink/40"
            >
              Falabella en los tres países <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <dl className="mt-10 grid max-w-lg grid-cols-3 gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line">
            {[
              [String(rows.length), "empresas"],
              ["3", "reguladores"],
              [formatUsd(total).replace("US$ ", ""), "en ventas (US$)"],
            ].map(([v, l]) => (
              <div key={l} className="bg-surface px-4 py-3">
                <dt className="text-xs text-ink-3">{l}</dt>
                <dd className="tabular mt-0.5 text-lg font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-surface ring-1 ring-line sm:aspect-[5/4] lg:aspect-square">
          <Towers towers={towers} />
          <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="rounded-full bg-paper/90 px-3 py-1.5 text-ink-2 ring-1 ring-line backdrop-blur">
              Cada edificio es una empresa. La altura, sus ventas.
            </span>
            <span className="flex gap-1.5">
              {stats.map((s) => (
                <span
                  key={s.country}
                  className="flex items-center gap-1.5 rounded-full bg-paper/90 px-2.5 py-1.5 ring-1 ring-line backdrop-blur"
                >
                  <span className={`h-2 w-2 rounded-full ${LOOK[s.country].dot}`} />
                  {s.name}
                </span>
              ))}
            </span>
          </div>
        </div>
      </section>

      <section id="tabla" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-10">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">La tabla</h2>
            <p className="mt-2 max-w-xl text-ink-2">
              Ordena por lo que te importe. Marca hasta cuatro con el <b>+</b> para compararlas.
            </p>
          </div>
          <p className="text-sm text-ink-3">
            Actualizado {new Date(DATA.built).toLocaleDateString("es-CO", { dateStyle: "long" })}
          </p>
        </div>
        <Explorer rows={rows} sectors={sectors} />
      </section>

      <section id="paises" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Cómo le fue a cada país</h2>
        <p className="mt-2 max-w-xl text-ink-2">
          Medianas de las empresas no financieras. La mediana es la empresa del medio: no la mueven
          los gigantes.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {stats.map((s) => (
            <article
              key={s.country}
              className="relative overflow-hidden rounded-3xl bg-surface p-6 ring-1 ring-line"
            >
              <span className={`absolute inset-x-0 top-0 h-1.5 ${LOOK[s.country].dot}`} />
              <div className="flex items-baseline justify-between">
                <h3 className="text-2xl font-bold">{s.name}</h3>
                <span className="text-sm text-ink-3">{s.count} empresas</span>
              </div>
              <p className="mt-1 text-sm text-ink-3">Fuente: {s.regulator}</p>
              <dl className="mt-6 space-y-3">
                {(
                  [
                    ["Margen neto", pct(s.netMargin)],
                    ["ROE", pct(s.roe)],
                    ["Deuda / activos", pct(s.debtRatio, 0)],
                  ] as const
                ).map(([l, v]) => (
                  <div
                    key={l}
                    className="flex items-baseline justify-between border-b border-line pb-3"
                  >
                    <dt className="text-ink-2">{l}</dt>
                    <dd className="tabular text-lg font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              {s.top && (
                <Link
                  href={`/empresa/${s.top.id}`}
                  className={`mt-5 flex items-center justify-between rounded-2xl px-4 py-3 text-sm ${LOOK[s.country].soft} hover:brightness-95`}
                >
                  <span>
                    <span className="block text-xs text-ink-3">La que más vende</span>
                    <span className="font-medium">{niceName(s.top.name)}</span>
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>

      <section id="analista" className="scroll-mt-20 bg-ink py-20 text-paper">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[0.8fr_1fr]">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Pregúntale a los datos.
            </h2>
            <p className="mt-4 max-w-md leading-relaxed text-paper/70">
              Escribe la pregunta como se la harías a un analista. Por dentro, un modelo busca
              empresas, arma rankings y compara usando la misma tabla de arriba.
            </p>
            <ul className="mt-8 space-y-4 text-sm text-paper/80">
              <li className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-co" />
                No inventa cifras: revisamos cada número de la respuesta contra lo que devolvieron
                las herramientas y te avisamos si alguno no cuadra.
              </li>
              <li className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cl" />
                Ves qué hizo, cuánto tardó y cuánto costó. Spoiler: cero, va en el plan gratis.
              </li>
              <li className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-pe" />
                No guardamos tus preguntas.
              </li>
            </ul>
          </div>
          <div className="text-ink">
            <Analyst enabled={Boolean(process.env.GEMINI_API_KEY)} suggestions={SUGGESTIONS} />
          </div>
        </div>
      </section>

      <section id="metodo" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1fr]">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Cómo se calcula</h2>
            <p className="mt-4 text-ink-2">
              Comparar empresas de tres países tiene trampas. Estas son las reglas que seguimos,
              para que sepas qué estás mirando.
            </p>
            <div className="mt-8 overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
              <table className="w-full text-sm">
                <caption className="border-b border-line px-4 py-3 text-left text-xs text-ink-3">
                  Tasas usadas, moneda local por dólar, {DATA.year}
                </caption>
                <thead className="text-left text-xs text-ink-3">
                  <tr>
                    <th className="px-4 py-2 font-normal">Moneda</th>
                    <th className="px-4 py-2 text-right font-normal">Promedio</th>
                    <th className="px-4 py-2 text-right font-normal">Cierre</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {DATA.fx.map((r) => (
                    <tr key={r.currency} className="border-t border-line" title={r.source}>
                      <td className="px-4 py-2.5 font-medium">{r.currency}</td>
                      <td className="px-4 py-2.5 text-right">{fmtRate(r.average)}</td>
                      <td className="px-4 py-2.5 text-right">{fmtRate(r.yearEnd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer items-center justify-between gap-4 text-lg font-medium">
                  {q}
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full ring-1 ring-line transition group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 leading-relaxed text-ink-2">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

const FAQ = [
  [
    "¿Por qué no están Ecopetrol, ISA o Grupo Argos?",
    "Las empresas que cotizan en la Bolsa de Colombia le reportan a la Superintendencia Financiera, y esa información no está publicada como datos abiertos. Lo que sí está abierto es Supersociedades, que cubre a casi todas las demás. Por eso del lado colombiano verás a las más grandes que le reportan a Supersociedades, no a las listadas. En Chile y Perú sí están las listadas.",
  ],
  [
    "¿Cómo pasan todo a dólares?",
    "Las ventas y la utilidad pasan con la tasa promedio del año, porque se fueron ganando mes a mes. Activos, pasivos y patrimonio pasan con la tasa del cierre, porque son una foto del 31 de diciembre. Es la misma regla que usan las normas contables cuando consolidan filiales en otro país.",
  ],
  [
    "¿Consolidado o individual?",
    "Cuando la empresa publica estados consolidados (la empresa con sus filiales), usamos esos. Si no, el separado. La ficha de cada empresa te dice cuál es.",
  ],
  [
    "¿Por qué los bancos no salen en margen o ROE?",
    "Un banco vive de prestar plata ajena, así que su deuda sobre activos siempre se ve altísima y sus ingresos no se parecen a los de una empresa normal. Mezclarlos daña las medianas. Siguen en la tabla cuando ordenas por ingresos, utilidad o activos.",
  ],
  [
    "¿Cada cuánto se actualiza?",
    "Una vez al año, cuando salen los estados del cierre, y cada mes revisamos si alguna empresa publicó tarde. Todo corre en GitHub Actions y no cuesta nada mantenerlo.",
  ],
] as const;
