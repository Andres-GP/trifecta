import { CHECKS, formatMoney, ratio, reorganized, type Company, type Growth } from "@trifecta/data";
import { Check, Minus } from "lucide-react";
import { LOOK, pct, signed } from "@/lib/country";
import { BACKTEST, constantSales, track } from "@/lib/history";

/** What the company did, what prices did and what the exchange rate did. */
export function GrowthSplit({ g, usd }: { g: Growth; usd: boolean }) {
  const parts = [
    ["De verdad", g.real, "Lo que creció sin contar la inflación"],
    [
      usd ? "Precios en dólares" : "Precios",
      g.prices,
      usd ? "Inflación de Estados Unidos: reporta en dólares" : "Inflación de su país",
    ],
    ...(usd ? [] : [["Moneda", g.currency, "Lo que ganó o perdió su moneda frente al dólar"]]),
  ] as const;
  return (
    <div className="rounded-xl bg-panel p-5 ring-1 ring-line">
      <p className="label">Ventas en dólares, por año</p>
      <p className={`num mt-1 text-3xl font-semibold ${g.dollars < 0 ? "text-down" : ""}`}>
        {signed(g.dollars)}
      </p>
      <p className="mt-1 text-xs text-fg-3">
        Promedio de {g.from} a {g.to}
      </p>
      <dl className="mt-5 divide-y divide-line border-t border-line">
        {parts.map(([label, v, hint]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-3">
            <dt className="text-sm">
              {label}
              <span className="block text-xs text-fg-3">{hint}</span>
            </dt>
            <dd className={`num shrink-0 text-base ${Number(v) < 0 ? "text-down" : ""}`}>
              {signed(Number(v))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function TrackRecord({ c }: { c: Company }) {
  const t = track(c.id);
  if (t.run.length < 2)
    return (
      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight">Su historia</h2>
        <p className="mt-2 max-w-2xl text-fg-2">
          Todavía no hay dos años que se puedan comparar: o empezó a reportar hace poco, o cambió de
          moneda o de tipo de estados financieros.
        </p>
      </section>
    );
  const bars = constantSales(t.run);
  const top = Math.max(...bars.map((b) => b.value), 1);
  const base = t.passed === null ? null : BACKTEST[t.passed];
  const first = t.run[0]?.year;

  return (
    <section className="mt-12">
      <h2 className="text-2xl font-bold tracking-tight">Su historia</h2>
      <p className="mt-1 max-w-2xl text-fg-2">
        Ventas de cada año en plata de {c.year}, para que la inflación no se vea como crecimiento.
      </p>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 rounded-xl bg-panel p-5 ring-1 ring-line">
          <div className="flex h-44 items-end gap-2 sm:gap-3">
            {bars.map((b) => (
              <div
                key={b.year}
                className="group flex h-full min-w-0 flex-1 flex-col justify-end"
                title={`${String(b.year)}: ${formatMoney(b.value, c.currency)}`}
              >
                <span className="num mb-1.5 truncate text-center text-[11px] text-fg-3 group-hover:text-fg">
                  {Math.round((b.value / top) * 100)}
                </span>
                <span
                  className={`mx-auto block w-full max-w-12 rounded-t ${LOOK[c.country].dot}`}
                  style={{ height: `${String(Math.max((b.value / top) * 80, 1))}%` }}
                />
              </div>
            ))}
          </div>
          <p className="mt-2 border-t border-line pt-2 text-[11px] text-fg-3">
            100 es su mejor año. Pasa el mouse para ver el monto.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="num w-full min-w-[420px] text-right text-xs">
              <thead className="text-fg-3">
                <tr>
                  <th className="py-1.5 text-left font-normal">Año</th>
                  {t.run.map((p) => (
                    <th key={p.year} className="py-1.5 pl-2 font-normal">
                      {p.year}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-fg-2">
                {(
                  [
                    ["Margen", "netMargin"],
                    ["ROE", "roe"],
                    ["Deuda", "debtRatio"],
                  ] as const
                ).map(([label, k]) => (
                  <tr key={k} className="border-t border-line">
                    <td className="py-2 text-left text-fg-3">{label}</td>
                    {t.run.map((p) => {
                      const v = ratio(p.figures, k);
                      return (
                        <td
                          key={p.year}
                          className={`py-2 pl-2 ${v !== null && v < 0 ? "text-down" : ""}`}
                        >
                          {pct(v, 0)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {reorganized(t.run) && (
            <p className="mt-3 text-xs text-fg-2">
              Ojo: en un solo año sus ventas cambiaron demasiado para ser crecimiento normal. Suele
              ser una fusión, una venta de filiales o un salto del precio de lo que vende, como el
              del litio en 2022. Por eso no entra al ranking de crecimiento.
            </p>
          )}
          {first !== undefined && first > 2019 && (
            <p className="mt-3 text-xs text-fg-3">
              Empieza en {first} porque antes no reportaba, o lo hacía en otra moneda o con otro
              tipo de estados.
            </p>
          )}
        </div>
        {t.growth && <GrowthSplit g={t.growth} usd={c.currency === "USD"} />}
      </div>

      {t.checks && base && (
        <div className="mt-4 grid gap-6 rounded-xl bg-panel p-5 ring-1 ring-line lg:grid-cols-[1.6fr_1fr]">
          <div>
            <h3 className="text-lg font-semibold">Seis preguntas de sí o no</h3>
            <ul className="mt-3 divide-y divide-line">
              {t.checks.map((q) => (
                <li key={q.id} className="flex items-start gap-3 py-3">
                  <span
                    className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${q.pass ? "bg-up/15 text-up" : "bg-fg-4 text-fg-3"}`}
                  >
                    {q.pass ? <Check className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                  </span>
                  <span className="text-sm">
                    {CHECKS[q.id].question} <b>{q.pass ? "Sí" : "No"}</b>
                    <span className="block text-xs text-fg-3">{CHECKS[q.id].detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:border-l lg:border-line lg:pl-6">
            <p className="label">Resultado</p>
            <p className="num mt-1 text-3xl font-semibold">{t.passed} de 6</p>
            <p className="mt-3 text-sm leading-relaxed text-fg-2">
              Revisamos los años pasados. De {base.cases} veces que una empresa sacó {t.passed} de
              6, el <b className="text-fg">{base.lostNext} %</b> perdió plata al año siguiente.
            </p>
            <a
              href="/crecimiento#prueba"
              className="mt-3 inline-block text-sm underline decoration-line-2 underline-offset-4 hover:decoration-fg"
            >
              Ver la prueba completa
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
