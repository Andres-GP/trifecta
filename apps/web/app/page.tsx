import { SECTORS, formatUsd, type Sector } from "@trifecta/data";
import { ArrowDown, ArrowRight, BadgeCheck } from "lucide-react";
import Link from "next/link";
import { Analyst } from "@/components/analyst";
import { Explorer } from "@/components/explorer";
import { Towers } from "@/components/towers";
import { LOOK, niceName, pct } from "@/lib/country";
import { DATA, countryStats, toRow } from "@/lib/data";
import { track } from "@/lib/history";

const SUGGESTIONS = [
  "¿Cuáles son las 5 empresas con más ingresos de los tres países?",
  "¿Qué minera tiene mejor margen, la de Chile o la de Perú?",
  "¿Qué empresas chilenas crecieron más, sin contar la inflación?",
] as const;

export default function Home() {
  const rows = DATA.companies.map((c) => toRow(c, track(c.id).growth?.real ?? null));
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
      <section className="mx-auto grid max-w-7xl gap-10 px-5 pt-14 pb-14 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:pt-20">
        <div>
          <p className="label flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-up" />
            </span>
            Cierre {DATA.year} · {rows.length} empresas · 3 reguladores
          </p>
          <h1 className="mt-5 text-[2.4rem] leading-[0.98] font-bold sm:text-[4.25rem]">
            Tres mercados.
            <br />
            <span className="bg-gradient-to-r from-co via-cl to-pe bg-clip-text text-transparent">
              Una sola tabla.
            </span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-fg-2">
            Colombia, Chile y Perú publican las cuentas de sus empresas cada uno a su manera, en su
            moneda y en su formato. Aquí están las más grandes, pasadas a dólares con la misma
            regla, listas para ponerlas lado a lado.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            {/* Native anchor: next/link ignores a second click when the URL already has the hash. */}
            <a
              href="#tabla"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-fg px-5 font-medium text-bg hover:bg-fg/90"
            >
              Abrir el screener <ArrowDown className="h-4 w-4" />
            </a>
            <Link
              href="/comparar?ids=cl-90749000,co-900017447,pe-20100128056"
              className="inline-flex h-11 items-center gap-2 rounded-lg px-5 font-medium text-fg-2 ring-1 ring-line-2 hover:bg-panel hover:text-fg"
            >
              Falabella en los tres países <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <dl className="mt-10 grid max-w-lg grid-cols-3 divide-x divide-line rounded-xl bg-panel/70 ring-1 ring-line">
            {[
              ["Ventas, US$", formatUsd(total).replace("US$ ", "")],
              ["Balances OK", `${String(rows.length)}/${String(rows.length)}`],
              ["Costo al mes", "$0"],
            ].map(([l, v]) => (
              <div key={l} className="px-4 py-3">
                <dt className="label">{l}</dt>
                <dd className="num mt-1 text-lg text-fg">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative aspect-[5/4] overflow-hidden rounded-2xl bg-panel/60 ring-1 ring-line">
          <div className="grid-bg absolute inset-0 opacity-60" />
          <Towers towers={towers} />
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between border-b border-line bg-bg/40 px-4 py-2.5 backdrop-blur">
            <span className="label">Ventas por empresa · escala log</span>
            <span className="flex gap-3">
              {stats.map((s) => (
                <span key={s.country} className="label flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-sm ${LOOK[s.country].dot}`} />
                  {s.country}
                </span>
              ))}
            </span>
          </div>
        </div>
      </section>

      <section id="tabla" className="mx-auto max-w-7xl scroll-mt-28 px-5 py-10">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label">01 · Screener</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Ordena por lo que te importe</h2>
          </div>
          <p className="max-w-sm text-sm text-fg-3 sm:text-right">
            Clic en una columna para ordenar. Marca hasta cuatro con <b className="text-fg-2">+</b>{" "}
            para compararlas. Tecla <kbd className="num text-fg-2">/</kbd> para buscar.
          </p>
        </div>
        <Explorer rows={rows} sectors={sectors} />
      </section>

      <section id="paises" className="mx-auto max-w-7xl scroll-mt-28 px-5 py-16">
        <p className="label">02 · Países</p>
        <h2 className="mt-2 text-3xl font-bold sm:text-4xl">La empresa del medio, en cada país</h2>
        <p className="mt-2 max-w-xl text-fg-2">
          Medianas de las empresas no financieras. La mediana no la mueven los gigantes.
        </p>
        <div className="mt-8 grid gap-3 md:grid-cols-3">
          {stats.map((s) => (
            <article
              key={s.country}
              className="group relative overflow-hidden rounded-xl bg-panel p-5 ring-1 ring-line transition hover:ring-line-2"
            >
              <div
                className={`pointer-events-none absolute -top-24 -right-24 h-48 w-48 rounded-full opacity-20 blur-3xl ${LOOK[s.country].dot}`}
              />
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-xl font-semibold">
                  <span className={`h-3 w-3 rounded-sm ${LOOK[s.country].dot}`} />
                  {s.name}
                </h3>
                <span className="label">{s.regulator}</span>
              </div>
              <dl className="mt-6 grid grid-cols-3 gap-2">
                {(
                  [
                    ["Margen", pct(s.netMargin)],
                    ["ROE", pct(s.roe)],
                    ["Deuda", pct(s.debtRatio, 0)],
                  ] as const
                ).map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-bg-2 px-3 py-2.5 ring-1 ring-line">
                    <dt className="label">{l}</dt>
                    <dd className="num mt-1 text-base text-fg">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-fg-3">{s.count} empresas en la tabla</p>
              {s.top && (
                <Link
                  href={`/empresa/${s.top.id}`}
                  className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm"
                >
                  <span>
                    <span className="label block">La que más vende</span>
                    <span className="mt-0.5 block font-medium">{niceName(s.top.name)}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-fg-3 transition group-hover:translate-x-0.5 group-hover:text-fg" />
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>

      <section id="analista" className="mx-auto max-w-7xl scroll-mt-28 px-5 py-16">
        <div className="grid gap-10 rounded-2xl bg-gradient-to-b from-panel to-bg-2 p-6 ring-1 ring-line sm:p-10 lg:grid-cols-[0.85fr_1fr]">
          <div>
            <p className="label">03 · Analista</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Pregúntale a la tabla</h2>
            <p className="mt-4 max-w-md leading-relaxed text-fg-2">
              Escribe como le hablarías a un analista. Un modelo decide qué herramienta usar
              (buscar, ordenar, comparar o ver la historia) y responde con los datos de arriba.
            </p>
            <ul className="mt-8 space-y-4 text-sm text-fg-2">
              <li className="flex gap-3">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-up" />
                Cada número de la respuesta se revisa contra lo que devolvieron las herramientas. Si
                alguno no cuadra, te lo marcamos.
              </li>
              <li className="flex gap-3">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-up" />
                Ves qué hizo, cuánto tardó y cuánto costó. Spoiler: cero, va en el plan gratis.
              </li>
              <li className="flex gap-3">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-up" />
                No guardamos tus preguntas.
              </li>
            </ul>
          </div>
          <Analyst enabled={Boolean(process.env.GEMINI_API_KEY)} suggestions={SUGGESTIONS} />
        </div>
      </section>

      <section id="metodo" className="mx-auto max-w-7xl scroll-mt-28 px-5 py-16">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1fr]">
          <div>
            <p className="label">04 · Método</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Las reglas del juego</h2>
            <p className="mt-4 text-fg-2">
              Comparar empresas de tres países tiene trampas. Estas son las reglas que seguimos,
              para que sepas exactamente qué estás mirando.
            </p>
            <ol className="mt-8 space-y-3">
              {[
                ["Ventas y utilidad", "tasa promedio del año"],
                ["Activos, pasivos y patrimonio", "tasa de cierre"],
                ["Ratios", "en moneda original, sin conversión"],
                ["Estados", "consolidados cuando existen"],
              ].map(([a, b], i) => (
                <li
                  key={a}
                  className="flex items-center gap-4 rounded-lg bg-panel px-4 py-3 ring-1 ring-line"
                >
                  <span className="num text-xs text-fg-3">0{i + 1}</span>
                  <span className="text-sm">{a}</span>
                  <span className="ml-auto text-right text-sm text-fg-3">{b}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer items-center justify-between gap-4 text-lg font-medium">
                  {q}
                  <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-md text-fg-3 ring-1 ring-line transition group-open:rotate-45 group-open:text-fg">
                    +
                  </span>
                </summary>
                <p className="mt-3 leading-relaxed text-fg-2">{a}</p>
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
    "¿Por qué dos tasas de cambio distintas?",
    "Las ventas y la utilidad se fueron ganando mes a mes, así que pasan con el promedio del año. Activos, pasivos y patrimonio son una foto del 31 de diciembre, así que pasan con la tasa de ese día. Es la misma regla que usan las normas contables cuando consolidan filiales en otro país.",
  ],
  [
    "¿Cómo sé que los números están bien?",
    "Antes de entrar a la tabla, cada empresa pasa una prueba simple: activos tienen que ser iguales a pasivos más patrimonio, con menos de 1% de diferencia. Las 244 la pasan. Y cada ficha enlaza al documento original del regulador.",
  ],
  [
    "¿Qué es crecer de verdad?",
    "Si una empresa vende 10% más pero los precios subieron 8%, creció cerca de 2%. En la historia de cada ficha quitamos la inflación de su país y separamos lo que hizo el dólar. Solo comparamos años con la misma moneda y el mismo tipo de estados: pasar de estados separados a consolidados infla las ventas sin que la empresa haya vendido más.",
  ],
  [
    "¿Por qué los bancos no salen en margen o ROE?",
    "Un banco vive de prestar plata ajena, así que su deuda siempre se ve altísima y sus ingresos no se parecen a los de una empresa normal. Mezclarlos daña las medianas. Siguen en la tabla cuando ordenas por ingresos o utilidad.",
  ],
  [
    "¿Cada cuánto se actualiza?",
    "Una vez al año con los estados del cierre, y cada mes un proceso automático revisa si alguna empresa publicó tarde. No cuesta nada mantenerlo.",
  ],
] as const;
