import { SECTORS, type Country } from "@trifecta/data";
import type { Metadata } from "next";
import Link from "next/link";
import { LOOK, niceName, pct, signed } from "@/lib/country";
import { BACKTEST, GROWERS, HISTORY } from "@/lib/history";

export const metadata: Metadata = {
  title: "Quién creció de verdad · Trifecta",
  description:
    "Las empresas de Colombia, Chile y Perú ordenadas por crecimiento real: sin la inflación y sin el efecto del dólar.",
};

const ALL = ["CO", "CL", "PE"] as const;
const SHOW = 15;

interface Props {
  searchParams: Promise<{ pais?: string | string[] }>;
}

export default async function GrowthPage({ searchParams }: Props) {
  const asked = [(await searchParams).pais ?? ""].flat()[0];
  const country: Country | undefined = ALL.find((c) => c === asked);
  const list = GROWERS.filter((c) => !country || c.country === country);
  const mirage = list.filter((c) => c.track.growth.dollars > 0 && c.track.growth.real < 0).length;
  const top = list.slice(0, SHOW);
  const bottom = list.slice(Math.max(SHOW, list.length - SHOW)).reverse();
  const cases = BACKTEST.reduce((s, r) => s + r.cases, 0);
  const first = HISTORY.years[0] ?? 0;
  const last = HISTORY.years.at(-1) ?? 0;

  return (
    <main className="mx-auto max-w-7xl px-5 pt-12">
      <p className="label">
        {first} a {last} · {list.length} empresas
      </p>
      <h1 className="mt-3 text-4xl font-bold sm:text-6xl">Quién creció de verdad</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-fg-2">
        Vender más en dólares puede ser mérito de la empresa, de la inflación o de la moneda. Aquí
        separamos las tres cosas.{" "}
        {mirage > 0 && (
          <b className="font-medium text-fg">
            {mirage} de estas {list.length} empresas crecieron en dólares, pero en realidad venden
            menos que antes.
          </b>
        )}
      </p>

      <nav aria-label="País" className="mt-8 flex flex-wrap gap-2">
        {[undefined, ...ALL].map((c) => (
          <Link
            key={c ?? "all"}
            href={c ? `/crecimiento?pais=${c}` : "/crecimiento"}
            aria-current={c === country ? "page" : undefined}
            className={`rounded-lg px-4 py-2 text-sm ring-1 ${c === country ? "bg-fg text-bg ring-fg" : "text-fg-2 ring-line hover:text-fg hover:ring-line-2"}`}
          >
            {c ? LOOK[c].name : "Los tres"}
          </Link>
        ))}
      </nav>

      <Table title="Las que más crecieron" list={top} />
      {bottom.length > 0 && <Table title="Las que más se achicaron" list={bottom} />}

      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-fg-3">
        Promedio por año entre el primer y el último año comparable. Solo empresas no financieras
        que venden más de US$ 100 millones y tienen tres años seguidos con la misma moneda y el
        mismo tipo de estados. Dejamos por fuera a las que cambiaron mucho en un solo año: suele ser
        una fusión, una venta de filiales o un salto del precio mundial, como el del litio en 2022.
        En las que venden petróleo, cobre o litio, el precio mundial mueve mucho las ventas.
      </p>

      <section id="prueba" className="mt-16 scroll-mt-28">
        <h2 className="text-3xl font-bold">¿Las seis preguntas sirven de algo?</h2>
        <p className="mt-3 max-w-2xl text-fg-2">
          En cada ficha hacemos seis preguntas de sí o no. Para saber si dicen algo del futuro, las
          respondimos en cada año pasado, solo con lo que se sabía entonces, y miramos quién perdió
          plata al año siguiente. Son {cases} casos.
        </p>
        <div className="mt-6 max-w-2xl rounded-xl bg-panel p-5 ring-1 ring-line">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-3">
              <tr>
                <th className="pb-3 font-normal">Respuestas buenas</th>
                <th className="pb-3 font-normal">Perdieron plata al año siguiente</th>
                <th className="pb-3 text-right font-normal">Casos</th>
              </tr>
            </thead>
            <tbody>
              {BACKTEST.map((r) => (
                <tr key={r.passed} className="border-t border-line">
                  <td className="num w-32 py-2.5">{r.passed} de 6</td>
                  <td className="py-2.5">
                    <span className="flex items-center gap-3">
                      <span className="h-3 w-full max-w-56">
                        <span
                          className="block h-full rounded-r bg-fg-2"
                          style={{ width: `${String(Math.max(r.lostNext, 1))}%` }}
                        />
                      </span>
                      <span className="num">{r.lostNext} %</span>
                    </span>
                  </td>
                  <td className="num py-2.5 text-right text-fg-3">{r.cases}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-2xl text-xs leading-relaxed text-fg-3">
          Una misma empresa aparece varias veces, una por año, y la muestra solo tiene empresas
          grandes que siguieron reportando. La pregunta que más pesa es si ganó plata todos los
          años. Esto habla de utilidades, no del precio de la acción, y no es asesoría de inversión.
        </p>
      </section>
    </main>
  );
}

function Table({ title, list }: { title: string; list: typeof GROWERS }) {
  return (
    <section className="mt-10">
      <h2 className="text-2xl font-bold">{title}</h2>
      <div className="mt-4 overflow-x-auto rounded-xl bg-panel ring-1 ring-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-right text-xs text-fg-3">
              <th className="px-4 py-3 text-left font-normal">Empresa</th>
              <th className="px-4 py-3 font-medium text-fg">Real</th>
              <th className="hidden px-4 py-3 font-normal sm:table-cell">Precios</th>
              <th className="hidden px-4 py-3 font-normal sm:table-cell">Moneda</th>
              <th className="px-4 py-3 font-normal">En dólares</th>
              <th className="hidden px-4 py-3 font-normal md:table-cell">Años</th>
              <th className="hidden px-4 py-3 font-normal md:table-cell">Preguntas</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const g = c.track.growth;
              return (
                <tr key={c.id} className="border-b border-line last:border-b-0 hover:bg-panel-2">
                  <td className="max-w-0 w-full px-4 py-3 sm:w-2/5">
                    <Link href={`/empresa/${c.id}`} className="flex min-w-0 items-center gap-2.5">
                      <span className={`h-6 w-1 shrink-0 rounded-full ${LOOK[c.country].dot}`} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{niceName(c.name)}</span>
                        <span className="block truncate text-xs text-fg-3">
                          {LOOK[c.country].code} · {SECTORS[c.sector]}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td
                    className={`num px-4 py-3 text-right font-semibold whitespace-nowrap ${g.real < 0 ? "text-down" : ""}`}
                  >
                    {signed(g.real)}
                  </td>
                  <td className="num hidden px-4 py-3 text-right text-fg-2 sm:table-cell">
                    {signed(g.prices)}
                  </td>
                  <td className="num hidden px-4 py-3 text-right text-fg-2 sm:table-cell">
                    {c.currency === "USD" ? "USD" : signed(g.currency)}
                  </td>
                  <td className="num px-4 py-3 text-right whitespace-nowrap text-fg-2">
                    {pct(g.dollars)}
                  </td>
                  <td className="num hidden px-4 py-3 text-right whitespace-nowrap text-fg-3 md:table-cell">
                    {g.from}-{g.to}
                  </td>
                  <td className="num hidden px-4 py-3 text-right text-fg-2 md:table-cell">
                    {c.track.passed === null ? "—" : `${String(c.track.passed)}/6`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
