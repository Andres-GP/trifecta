import { describe, expect, it } from "vitest";
import {
  conceptKey,
  formatMoney,
  formatUsd,
  parseChileXbrl,
  parsePeru,
  pickColombia,
  pickPeru,
  ratio,
  ratios,
  repair,
  scopeOf,
  sectorForPeru,
  sectorFromCiiu,
  sectorFromCiiuRev3,
  summarize,
  toUsd,
  type FxRate,
  type SmvRecord,
  type SuperRow,
} from "../src/index.js";

const xbrl = (opts: { prefix?: string; quote?: string; scheme?: string; unit?: string } = {}) => {
  const p = opts.prefix ?? "xbrli:";
  const q = opts.quote ?? '"';
  const scheme = opts.scheme ?? "http://www.svs.cl/rut";
  const unit = opts.unit ?? "CLP";
  const ctx = (id: string, period: string, segment = "") =>
    `<${p}context id=${q}${id}${q}><${p}entity><${p}identifier scheme=${q}${scheme}${q}>0090749000-9</${p}identifier>${segment}</${p}entity><${p}period>${period}</${p}period></${p}context>`;
  return [
    "<xbrl>",
    ctx("Now", `<${p}instant>2025-12-31</${p}instant>`),
    ctx("Before", `<${p}instant>2024-12-31</${p}instant>`),
    ctx("Year", `<${p}startDate>2025-01-01</${p}startDate><${p}endDate>2025-12-31</${p}endDate>`),
    ctx(
      "Seg",
      `<${p}instant>2025-12-31</${p}instant>`,
      `<${p}segment><xbrldi:explicitMember dimension="x">y</xbrldi:explicitMember></${p}segment>`,
    ),
    `<ifrs-full:Assets contextRef=${q}Seg${q} unitRef=${q}${unit}${q}>1</ifrs-full:Assets>`,
    `<ifrs-full:Assets contextRef=${q}Before${q} unitRef=${q}${unit}${q}>2</ifrs-full:Assets>`,
    `<ifrs-full:Assets decimals="-3" contextRef=${q}Now${q} unitRef=${q}${unit}${q}>1000</ifrs-full:Assets>`,
    `<ifrs-full:Liabilities contextRef=${q}Now${q} unitRef=${q}${unit}${q}>600</ifrs-full:Liabilities>`,
    `<ifrs-full:Equity contextRef=${q}Now${q} unitRef=${q}${unit}${q}>400</ifrs-full:Equity>`,
    `<ifrs-full:Revenue contextRef=${q}Year${q} unitRef=${q}${unit}${q}>500</ifrs-full:Revenue>`,
    `<ifrs-full:ProfitLoss contextRef=${q}Year${q} unitRef=${q}${unit}${q}>-50</ifrs-full:ProfitLoss>`,
    "</xbrl>",
  ].join("\n");
};

describe("Chile XBRL", () => {
  it.each([
    { label: "prefixed, double quotes" },
    { label: "default namespace", prefix: "" },
    { label: "single quotes, new scheme", quote: "'", scheme: "https://www.cmfchile.cl/RUT" },
  ])("reads whole-company facts at year end ($label)", (opts) => {
    const f = parseChileXbrl(xbrl(opts), "2025-12-31");
    expect(f.rut).toBe("90749000");
    expect(f.currency).toBe("CLP");
    expect(f.figures).toEqual({
      totalAssets: 1000,
      totalLiabilities: 600,
      equity: 400,
      revenue: 500,
      netIncome: -50,
    });
  });

  it("knows companies that report in dollars", () => {
    expect(parseChileXbrl(xbrl({ unit: "USD" }), "2025-12-31").currency).toBe("USD");
  });

  it("fails loudly without a RUT or without facts for the period", () => {
    expect(() => parseChileXbrl("<xbrl/>", "2025-12-31")).toThrow(/RUT/);
    expect(() => parseChileXbrl(xbrl(), "2023-12-31")).toThrow(/no CLP or USD/);
  });
});

const smv = (over: Partial<SmvRecord> = {}): SmvRecord => ({
  RPJ: "B30002",
  TipoEmpresa: "EMPRESAS EMISORAS",
  TipoSector: "INDUSTRIALES",
  NombreEmpresa: " ALICORP S.A.A. ",
  RUC: "20100055237",
  CIIU: "1549",
  Ejercicio: "2025",
  TipoInformacion: "Anual Individual",
  Moneda: "Soles",
  ActivoTotal: 100,
  PasivoTotal: 60,
  PatrimonioTotal: 40,
  TotalIngreso: 80,
  UtilidadNeta: 8,
  ...over,
});

describe("Peru SMV", () => {
  it("converts thousands, currency and sector", () => {
    const f = parsePeru(smv());
    expect(f.name).toBe("ALICORP S.A.A.");
    expect(f.currency).toBe("PEN");
    expect(f.sector).toBe("consumer");
    expect(f.figures.totalAssets).toBe(100_000);
    expect(f.figures.netIncome).toBe(8000);
    expect(parsePeru(smv({ Moneda: "D lares", UtilidadNeta: null })).currency).toBe("USD");
    expect(parsePeru(smv({ UtilidadNeta: null })).figures.netIncome).toBeUndefined();
    expect(() => parsePeru(smv({ Moneda: "Euros" }))).toThrow(/currency/);
  });

  it("keeps issuers only and prefers consolidated statements", () => {
    const picked = pickPeru([
      smv(),
      smv({ TipoInformacion: "Anual Consolidada", ActivoTotal: 200 }),
      smv({ TipoInformacion: "Anual Individual", ActivoTotal: 300 }),
      smv({ RUC: "1", TipoEmpresa: "SOCIEDADES AGENTES DE BOLSA" }),
      smv({ RUC: "2", ActivoTotal: null }),
    ]);
    expect(picked).toHaveLength(1);
    expect(picked[0]?.scope).toBe("consolidated");
    expect(picked[0]?.figures.totalAssets).toBe(200_000);
  });
});

const row = (concepto: string, valor: string, over: Partial<SuperRow> = {}): SuperRow => ({
  nit: "860005224",
  numero_radicado: "2026-01-1",
  punto_entrada: "20 NIIF Plenas - Separado Grupo 1",
  concepto,
  valor,
  ...over,
});

describe("Colombia Supersociedades", () => {
  it("matches concepts through broken accents and keeps the best scope", () => {
    expect(conceptKey("Ganancia (p\uFFFDrdida)")).toBe(conceptKey("Ganancia (pérdida)"));
    const [f, ...rest] = pickColombia([
      row("Total de activos", "10"),
      row("Ganancia (p\uFFFDrdida)", "2"),
      row("Otra cosa", "99"),
      row("Total de activos", "abc", { numero_radicado: "x" }),
      row("Total de activos", "50", {
        numero_radicado: "2026-01-2",
        punto_entrada: "30 NIIF Plenas - Consolidado Grupo 1",
      }),
      row("Total de activos", "7", { nit: "1", punto_entrada: "10 NIIF Plenas - Individual" }),
      row("Total de activos", "8", { nit: "1", punto_entrada: "10 NIIF Plenas - Individual" }),
    ]);
    expect(f).toMatchObject({ scope: "consolidated", figures: { totalAssets: 50_000 } });
    expect(rest[0]).toMatchObject({
      nit: "1",
      scope: "individual",
      figures: { totalAssets: 7000 },
    });
    expect(scopeOf("NIIF Pymes - Individual")).toBe("individual");
  });

  it("repairs names", () => {
    expect(repair("COMUNICACI\uFFFDN CELULAR")).toBe("COMUNICACIÓN CELULAR");
  });
});

describe("sectors", () => {
  it.each([
    ["C1103", "consumer"],
    ["B0510", "mining"],
    ["B0610", "energy"],
    ["G4661", "energy"],
    ["G4731", "energy"],
    ["G4711", "retail"],
    ["J6120", "telecom"],
    ["H4930", "transport"],
    ["D3511", "utilities"],
    ["F4111", "real-estate"],
    ["L6810", "real-estate"],
    ["A0125", "agro"],
    ["Q8610", "health"],
    ["K6420", "financial"],
    ["C2023", "industrial"],
    ["N8220", "other"],
    ["", "other"],
  ])("rev. 4 %s is %s", (code, sector) => {
    expect(sectorFromCiiu(code)).toBe(sector);
  });

  it.each([
    ["0500", "agro"],
    ["1110", "energy"],
    ["2320", "energy"],
    ["1320", "mining"],
    ["1549", "consumer"],
    ["2694", "industrial"],
    ["4010", "utilities"],
    ["4520", "real-estate"],
    ["5050", "energy"],
    ["5211", "retail"],
    ["6420", "telecom"],
    ["6110", "transport"],
    ["6599", "financial"],
    ["7010", "real-estate"],
    ["8511", "health"],
    ["9999", "other"],
    ["x", "other"],
  ])("rev. 3 %s is %s", (code, sector) => {
    expect(sectorFromCiiuRev3(code)).toBe(sector);
  });

  it("uses Peru's coarse sector first and the CIIU to refine it", () => {
    expect(sectorForPeru("BANCOS", "6519")).toBe("financial");
    expect(sectorForPeru("INDUSTRIALES", "2320")).toBe("energy");
    expect(sectorForPeru("INDUSTRIALES", "9999")).toBe("industrial");
    expect(sectorForPeru("DIVERSOS", "6420")).toBe("other");
    expect(sectorForPeru("NUEVO", "1549")).toBe("consumer");
  });
});

describe("money", () => {
  const rate: FxRate = { currency: "COP", year: 2025, average: 4000, yearEnd: 3800, source: "x" };

  it("summarizes a daily series", () => {
    expect(summarize([0, 10, Number.NaN, 20])).toEqual({ average: 15, yearEnd: 20 });
    expect(() => summarize([])).toThrow();
  });

  it("converts flows at the average and balances at year end", () => {
    expect(toUsd({ revenue: 8000, totalAssets: 7600 }, "COP", rate)).toEqual({
      revenue: 2,
      totalAssets: 2,
    });
    expect(toUsd({ revenue: 5 }, "USD", undefined)).toEqual({ revenue: 5 });
    expect(() => toUsd({ revenue: 5 }, "CLP", rate)).toThrow();
  });

  it("formats short amounts", () => {
    expect(formatUsd(13_550_000_000)).toBe("US$ 13,6 mil M");
    expect(formatUsd(-2_400_000)).toBe("−US$ 2,4 M");
    expect(formatMoney(7.5e12, "COP")).toBe("$ 7,5 billones");
    expect(formatMoney(950, "PEN")).toBe("S/ 950");
    expect(formatUsd(undefined)).toBe("—");
  });
});

describe("ratios", () => {
  const f = {
    revenue: 100,
    netIncome: 10,
    equity: 50,
    totalAssets: 200,
    totalLiabilities: 150,
    currentAssets: 30,
    currentLiabilities: 20,
  };

  it("computes every ratio", () => {
    expect(ratios(f)).toEqual({
      netMargin: 10,
      roe: 20,
      roa: 5,
      debtRatio: 75,
      currentRatio: 1.5,
    });
  });

  it("refuses ratios that would mislead", () => {
    expect(ratio({ ...f, equity: -5 }, "roe")).toBeNull();
    expect(ratio({ revenue: 0, netIncome: 1 }, "netMargin")).toBeNull();
    expect(ratio({}, "currentRatio")).toBeNull();
  });
});
