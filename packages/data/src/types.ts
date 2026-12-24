/** One schema for company financials across Colombia, Chile and Peru. */

export type Country = "CO" | "CL" | "PE";
export type Currency = "COP" | "CLP" | "PEN" | "USD";
export type Regulator = "Supersociedades" | "CMF" | "SMV";
export type Scope = "consolidated" | "separate" | "individual";

export const COUNTRIES: Record<
  Country,
  { name: string; currency: Currency; regulator: Regulator }
> = {
  CO: { name: "Colombia", currency: "COP", regulator: "Supersociedades" },
  CL: { name: "Chile", currency: "CLP", regulator: "CMF" },
  PE: { name: "Perú", currency: "PEN", regulator: "SMV" },
};

/** Amounts in full units of a currency (not thousands). */
export interface Figures {
  revenue?: number;
  netIncome?: number;
  totalAssets?: number;
  totalLiabilities?: number;
  equity?: number;
  currentAssets?: number;
  currentLiabilities?: number;
  cash?: number;
}

export type FigureName = keyof Figures;

/** Balance-sheet items convert at the year-end rate; flows at the year average. */
export const FLOWS: readonly FigureName[] = ["revenue", "netIncome"];

export interface Source {
  readonly regulator: Regulator;
  /** Filing id, radicado or file name, whatever the regulator uses to identify it. */
  readonly filing: string;
  readonly url: string;
  readonly scope: Scope;
}

export interface Company {
  /** Stable id: country plus tax id, e.g. "co-860005224". */
  readonly id: string;
  readonly country: Country;
  readonly taxId: string;
  readonly name: string;
  readonly sector: Sector;
  /** The regulator's own activity label, kept for reference. */
  readonly activity: string;
  readonly year: number;
  /** Currency the company reports in. Several Chilean and Peruvian companies report in dollars. */
  readonly currency: Currency;
  readonly figures: Figures;
  readonly usd: Figures;
  readonly source: Source;
}

export interface FxRate {
  readonly currency: Currency;
  readonly year: number;
  /** Local currency per US dollar. */
  readonly average: number;
  readonly yearEnd: number;
  readonly source: string;
}

export interface Dataset {
  readonly built: string;
  readonly year: number;
  readonly fx: readonly FxRate[];
  readonly companies: readonly Company[];
}

export type Sector =
  | "energy"
  | "mining"
  | "utilities"
  | "consumer"
  | "retail"
  | "industrial"
  | "telecom"
  | "transport"
  | "real-estate"
  | "agro"
  | "health"
  | "financial"
  | "other";

export const SECTORS: Record<Sector, string> = {
  energy: "Petróleo y combustibles",
  mining: "Minería",
  utilities: "Energía, agua y gas",
  consumer: "Alimentos y bebidas",
  retail: "Comercio",
  industrial: "Industria",
  telecom: "Telecom y tecnología",
  transport: "Transporte y logística",
  "real-estate": "Construcción e inmobiliario",
  agro: "Agro y pesca",
  health: "Salud",
  financial: "Financiero",
  other: "Holdings y otros",
};
