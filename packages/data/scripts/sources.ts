/** Downloads from the three regulators, the central banks and the statistics offices. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync, strFromU8 } from "fflate";
import {
  parseChileXbrl,
  pickColombia,
  pickPeru,
  repair,
  round,
  sectorFromCiiu,
  summarize,
  type Company,
  type FxRate,
  type Inflation,
  type Sector,
  type SmvRecord,
  type SuperRow,
} from "../src/index.js";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(ROOT, ".cache");
const end = (year: number) => `${String(year)}-12-31`;
const UA = "trifecta-dataset (+https://github.com/Andres-GP/trifecta)";
const R = "\uFFFD";

async function cached(
  name: string,
  load: () => Promise<Buffer>,
  valid: (b: Buffer) => boolean = () => true,
): Promise<Buffer> {
  const file = join(CACHE, name);
  try {
    return await readFile(file);
  } catch {
    const data = await load();
    if (!valid(data)) throw new Error(`unexpected response: ${data.subarray(0, 60).toString()}`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
    return data;
  }
}

async function http(
  url: string,
  init: { method?: string; body?: string; headers?: Record<string, string> } = {},
  tries = 4,
): Promise<Buffer> {
  let wait = 2000;
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { "user-agent": UA, ...init.headers },
        signal: AbortSignal.timeout(240_000),
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (res.status < 500 && res.status !== 429) throw new Error(`${String(res.status)} ${url}`);
      if (i >= tries) throw new Error(`${String(res.status)} after retries: ${url}`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await new Promise((r) => setTimeout(r, wait));
    wait *= 2;
  }
}

async function socrata<T>(dataset: string, params: Record<string, string>): Promise<T[]> {
  const q = new URLSearchParams(params).toString();
  const body = await http(`https://www.datos.gov.co/resource/${dataset}.json?${q}`);
  return JSON.parse(body.toString("utf8")) as T[];
}

/* ------------------------------------------------------------------ FX */

export async function fx(year: number): Promise<FxRate[]> {
  const cop = await socrata<{ valor: string }>("32sa-8pi3", {
    $select: "valor",
    $where: `vigenciadesde between '${String(year)}-01-01T00:00:00' and '${end(year)}T00:00:00'`,
    $order: "vigenciadesde",
    $limit: "1000",
  });
  const clp = JSON.parse(
    (await http(`https://mindicador.cl/api/dolar/${String(year)}`)).toString("utf8"),
  ) as { serie: { fecha: string; valor: number }[] };
  const pen = JSON.parse(
    (
      await http(
        `https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04640PD/json/${String(year)}-01-01/${end(year)}`,
      )
    ).toString("utf8"),
  ) as { periods: { values: string[] }[] };

  return [
    {
      currency: "COP",
      year,
      ...summarize(cop.map((r) => Number(r.valor))),
      source: "TRM, Superintendencia Financiera (datos.gov.co)",
    },
    {
      currency: "CLP",
      year,
      ...summarize(
        [...clp.serie].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((r) => r.valor),
      ),
      source: "Dólar observado, Banco Central de Chile (mindicador.cl)",
    },
    {
      currency: "PEN",
      year,
      ...summarize(pen.periods.map((p) => Number(p.values[0]))),
      source: "Tipo de cambio SBS venta, BCRP",
    },
  ];
}

/** Average inflation of each year, in %. Yearly averages match flows, which add up over the year. */
export async function inflation(years: readonly number[]): Promise<Inflation[]> {
  const from = Math.min(...years);
  const to = Math.max(...years);
  const bank = JSON.parse(
    (
      await http(
        `https://api.worldbank.org/v2/country/COL;CHL;PER/indicator/FP.CPI.TOTL.ZG?format=json&per_page=200&date=${String(from)}:${String(to)}`,
      )
    ).toString("utf8"),
  ) as [unknown, { countryiso3code: string; date: string; value: number | null }[]];
  // The World Bank publishes the US figure months later than the other three.
  const csv = (
    await http(
      `https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCSL&cosd=${String(from - 1)}-01-01&coed=${end(to)}`,
    )
  ).toString("utf8");
  const monthly = csv.split("\n").flatMap((l) => {
    const [d = "", v = ""] = l.trim().split(",");
    return /^\d{4}/.test(d) && Number(v) > 0 ? [{ year: Number(d.slice(0, 4)), v: Number(v) }] : [];
  });
  const usMean = (y: number) => {
    const m = monthly.filter((x) => x.year === y);
    if (m.length < 11) throw new Error(`US CPI ${String(y)}: only ${String(m.length)} months`);
    return m.reduce((s, x) => s + x.v, 0) / m.length;
  };
  const ISO = { COP: "COL", CLP: "CHL", PEN: "PER" } as const;
  return years.flatMap((year) => [
    ...(["COP", "CLP", "PEN"] as const).map((currency) => {
      const v = bank[1].find(
        (r) => r.countryiso3code === ISO[currency] && r.date === String(year),
      )?.value;
      if (typeof v !== "number") throw new Error(`no inflation for ${currency} ${String(year)}`);
      return { currency, year, rate: round(v) };
    }),
    { currency: "USD" as const, year, rate: round((usMean(year) / usMean(year - 1) - 1) * 100) },
  ]);
}

/* ------------------------------------------------------------- Colombia */

const CO_CONCEPTS = [
  "Total de activos",
  "Total pasivos",
  "Patrimonio total",
  "Activos corrientes totales",
  "Pasivos corrientes totales",
  "Efectivo y equivalentes al efectivo",
  "Ingresos de actividades ordinarias",
  `Ganancia (p${R}rdida)`,
];
const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

export type Raw = Omit<Company, "usd">;

/** The biggest companies by revenue in a year. */
export async function colombiaTop(year: number, limit = 45): Promise<string[]> {
  // The biggest companies by revenue. Full-IFRS filers only, and a ceiling that drops
  // filings reported in pesos instead of thousands (they show up as absurd values).
  const ranking = await socrata<{ nit: string }>("prwj-nzxa", {
    $select: "nit",
    $where: [
      `concepto='Ingresos de actividades ordinarias'`,
      `fecha_corte='${end(year)}T00:00:00'`,
      `periodo='Periodo Actual'`,
      `valor::number < 150000000000`,
      `punto_entrada like '%Plenas%'`,
    ].join(" AND "),
    $order: "valor::number DESC",
    $limit: String(limit * 2),
  });
  return [...new Set(ranking.map((r) => r.nit))].slice(0, limit);
}

export async function colombia(year: number, nits: readonly string[]): Promise<Raw[]> {
  const where = (extra: string) =>
    [
      `nit in (${nits.map(quote).join(",")})`,
      `fecha_corte='${end(year)}T00:00:00'`,
      `periodo='Periodo Actual'`,
      extra,
    ].join(" AND ");
  const select = "nit,numero_radicado,punto_entrada,concepto,valor";
  const concepts = `concepto in (${CO_CONCEPTS.map(quote).join(",")})`;
  const [balance, income, cover] = await Promise.all([
    socrata<SuperRow>("pfdp-zks5", { $select: select, $where: where(concepts), $limit: "50000" }),
    socrata<SuperRow>("prwj-nzxa", { $select: select, $where: where(concepts), $limit: "50000" }),
    socrata<{ nit: string; concepto: string; valor: string }>("6hqw-m3dm", {
      $select: "nit,concepto,valor",
      $where: [
        `nit in (${nits.map(quote).join(",")})`,
        `concepto in (${[`Raz${R}n social de la sociedad`, `Clasificaci${R}n Industrial Internacional Uniforme Versi${R}n 4 A.C (CIIU)`].map(quote).join(",")})`,
      ].join(" AND "),
      // Oldest first, so the latest name and activity win.
      $order: "fecha_corte",
      $limit: "5000",
    }),
  ]);
  const names = new Map<string, string>();
  const ciiu = new Map<string, string>();
  for (const c of cover) {
    if (c.concepto.startsWith("Raz")) names.set(c.nit, repair(c.valor.trim()));
    else ciiu.set(c.nit, repair(c.valor.trim()));
  }
  return pickColombia([...balance, ...income]).map((f) => {
    const activity = ciiu.get(f.nit) ?? "";
    return {
      id: `co-${f.nit}`,
      country: "CO",
      taxId: f.nit,
      name: names.get(f.nit) ?? `NIT ${f.nit}`,
      sector: sectorFromCiiu(activity.split(" - ")[0] ?? ""),
      activity: activity.split(" - ").slice(1).join(" - ") || activity,
      year,
      currency: "COP",
      figures: f.figures,
      source: {
        regulator: "Supersociedades",
        filing: f.filing,
        url: `https://www.datos.gov.co/resource/pfdp-zks5.json?nit=${f.nit}`,
        scope: f.scope,
      },
    };
  });
}

/* ---------------------------------------------------------------- Chile */

/** Largest non-bank companies filing with the CMF. Banks and insurers use other taxonomies. */
const CHILE: { rut: string; name: string; sector: Sector; activity: string }[] = [
  { rut: "90749000", name: "Falabella", sector: "retail", activity: "Tiendas por departamento" },
  { rut: "93834000", name: "Cencosud", sector: "retail", activity: "Supermercados" },
  { rut: "99579730", name: "Ripley Corp", sector: "retail", activity: "Tiendas por departamento" },
  { rut: "76012676", name: "SMU", sector: "retail", activity: "Supermercados" },
  { rut: "93007000", name: "SQM", sector: "mining", activity: "Litio y fertilizantes" },
  { rut: "91297000", name: "CAP", sector: "mining", activity: "Hierro y acero" },
  { rut: "61704000", name: "Codelco", sector: "mining", activity: "Cobre (estatal)" },
  { rut: "92604000", name: "ENAP", sector: "energy", activity: "Petróleo (estatal)" },
  { rut: "93458000", name: "Arauco", sector: "industrial", activity: "Celulosa y madera" },
  {
    rut: "90690000",
    name: "Empresas Copec",
    sector: "energy",
    activity: "Combustibles y forestal",
  },
  { rut: "90222000", name: "Empresas CMPC", sector: "industrial", activity: "Celulosa y papel" },
  { rut: "76536353", name: "Enel Chile", sector: "utilities", activity: "Generación eléctrica" },
  {
    rut: "94271000",
    name: "Enel Américas",
    sector: "utilities",
    activity: "Distribución eléctrica",
  },
  { rut: "96505760", name: "Colbún", sector: "utilities", activity: "Generación eléctrica" },
  { rut: "88006900", name: "Engie Energía Chile", sector: "utilities", activity: "Generación" },
  { rut: "61808000", name: "Aguas Andinas", sector: "utilities", activity: "Agua potable" },
  { rut: "89862200", name: "LATAM Airlines", sector: "transport", activity: "Aerolínea" },
  { rut: "90160000", name: "Vapores (CSAV)", sector: "transport", activity: "Transporte marítimo" },
  { rut: "90413000", name: "CCU", sector: "consumer", activity: "Cervezas y bebidas" },
  { rut: "91144000", name: "Embotelladora Andina", sector: "consumer", activity: "Bebidas" },
  { rut: "90227000", name: "Viña Concha y Toro", sector: "consumer", activity: "Vinos" },
  { rut: "93281000", name: "Coca-Cola Embonor", sector: "consumer", activity: "Bebidas" },
  { rut: "76129263", name: "Agrosuper", sector: "consumer", activity: "Carnes" },
  { rut: "96896990", name: "Hortifrut", sector: "agro", activity: "Berries" },
  { rut: "92580000", name: "Entel", sector: "telecom", activity: "Telecomunicaciones" },
  { rut: "83628100", name: "Sonda", sector: "telecom", activity: "Servicios de TI" },
  {
    rut: "94627000",
    name: "Parque Arauco",
    sector: "real-estate",
    activity: "Centros comerciales",
  },
  {
    rut: "96885880",
    name: "Salfacorp",
    sector: "real-estate",
    activity: "Ingeniería y construcción",
  },
  { rut: "92434000", name: "Besalco", sector: "real-estate", activity: "Construcción" },
  { rut: "93711000", name: "Camanchaca", sector: "agro", activity: "Pesca y salmones" },
  { rut: "91705000", name: "Quiñenco", sector: "other", activity: "Holding" },
];

function cmfUrl(rut: string, year: number): string {
  const file = `${rut}_${String(year)}12_C.zip`;
  const q = new URLSearchParams({
    rut,
    mm: "12",
    aa: String(year),
    archivo: file,
    desc_archivo: "Estados financieros (XBRL)",
    tipo_archivo: "XBRL",
  });
  return `https://www.cmfchile.cl/institucional/inc/inf_financiera/ifrs/safec_ifrs_verarchivo.php?${q.toString()}`;
}

async function chileOne(c: (typeof CHILE)[number], year: number): Promise<Raw[]> {
  try {
    const zip = await cached(
      `cl/${c.rut}_${String(year)}.zip`,
      () => http(cmfUrl(c.rut, year)),
      (b) => b[0] === 0x50 && b[1] === 0x4b, // "PK", a real zip
    );
    const files = unzipSync(new Uint8Array(zip), { filter: (f) => f.name.endsWith(".xbrl") });
    const [name, bytes] = Object.entries(files)[0] ?? [];
    if (!name || !bytes) throw new Error("zip without an XBRL instance");
    const filing = parseChileXbrl(strFromU8(bytes), end(year));
    // Some filings carry another company's RUT inside. The CMF names the file by who filed it.
    if (filing.rut !== c.rut && !name.startsWith(`${c.rut}_`))
      throw new Error(`RUT mismatch: ${filing.rut}`);
    return [
      {
        id: `cl-${c.rut}`,
        country: "CL",
        taxId: c.rut,
        name: c.name,
        sector: c.sector,
        activity: c.activity,
        year,
        currency: filing.currency,
        figures: filing.figures,
        source: { regulator: "CMF", filing: name, url: cmfUrl(c.rut, year), scope: "consolidated" },
      },
    ];
  } catch (e) {
    console.warn(
      `  CL ${c.name} ${String(year)}: skipped (${e instanceof Error ? e.message : String(e)})`,
    );
    return [];
  }
}

/** Four at a time: fast enough, and gentle with the regulator's server. */
export async function chile(year: number): Promise<Raw[]> {
  const out: Raw[] = [];
  for (let i = 0; i < CHILE.length; i += 4)
    out.push(...(await Promise.all(CHILE.slice(i, i + 4).map((c) => chileOne(c, year)))).flat());
  return out;
}

/* ----------------------------------------------------------------- Peru */

async function smv(year: number, tipo: "I" | "C"): Promise<SmvRecord[]> {
  const op = "obtener_InfoFinanciera";
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><${op} xmlns="http://tempuri.org/"><Ejercicio>${String(year)}</Ejercicio><Periodo>A</Periodo><Tipo>${tipo}</Tipo></${op}></soap:Body></soap:Envelope>`;
  const body = await cached(`pe/${String(year)}_${tipo}.xml`, () =>
    http("https://mvnet.smv.gob.pe/ws_od_eeff/WebServiceInfoFinanciera.asmx", {
      method: "POST",
      headers: {
        "content-type": "text/xml; charset=utf-8",
        soapaction: `"http://tempuri.org/${op}"`,
      },
      body: envelope,
    }),
  );
  const m = new RegExp(`<${op}Result>([\\s\\S]*)</${op}Result>`).exec(body.toString("utf8"));
  const text = (m?.[1] ?? "[]")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  return JSON.parse(text || "[]") as SmvRecord[];
}

export async function peru(year: number): Promise<Raw[]> {
  const records = [...(await smv(year, "I")), ...(await smv(year, "C"))];
  return pickPeru(records).map((f) => ({
    id: `pe-${f.ruc}`,
    country: "PE",
    taxId: f.ruc,
    name: f.name,
    sector: f.sector,
    activity: f.activity,
    year,
    currency: f.currency,
    figures: f.figures,
    source: {
      regulator: "SMV",
      filing: `${f.rpj} ${String(year)} anual`,
      url: "https://mvnet.smv.gob.pe/SMV.OpenData.Web/Views/Datasets/Informacion_Financiera.aspx",
      scope: f.scope,
    },
  }));
}
