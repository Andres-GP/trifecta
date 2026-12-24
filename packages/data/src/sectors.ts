import type { Sector } from "./types.js";

/**
 * Maps a CIIU (ISIC) code to one of our sectors. Colombia uses ISIC rev. 4 with a
 * section letter in front ("C1103"); Peru reports bare four-digit codes.
 */
export function sectorFromCiiu(code: string): Sector {
  const clean = code.trim().toUpperCase();
  const digits = clean.replace(/^[A-U]/, "");
  const division = Number(digits.slice(0, 2));
  if (!Number.isFinite(division) || digits.length < 2) return "other";
  if (division <= 3) return "agro";
  if (division === 5 || division === 7 || division === 8) return "mining";
  if (division === 6 || division === 9 || division === 19) return "energy";
  if (division >= 10 && division <= 12) return "consumer";
  if (division >= 13 && division <= 33) return "industrial";
  if (division === 35 || division === 36 || division === 37) return "utilities";
  if (division >= 41 && division <= 43) return "real-estate";
  if (/^4661/.test(digits)) return "energy";
  if (/^473/.test(digits)) return "energy";
  if (division >= 45 && division <= 47) return "retail";
  if (division >= 49 && division <= 53) return "transport";
  if (division >= 58 && division <= 63) return "telecom";
  if (division >= 64 && division <= 66) return "financial";
  if (division === 68) return "real-estate";
  if (division >= 86 && division <= 88) return "health";
  return "other";
}

/** Peru still reports ISIC rev. 3, where the divisions sit in different places. */
export function sectorFromCiiuRev3(code: string): Sector {
  const digits = code.trim().replace(/\D/g, "");
  const division = Number(digits.slice(0, 2));
  if (digits.length < 2 || !Number.isFinite(division)) return "other";
  if (division <= 5) return "agro";
  if (division === 11 || division === 23) return "energy";
  if (division >= 10 && division <= 14) return "mining";
  if (division === 15 || division === 16) return "consumer";
  if (division >= 17 && division <= 37) return "industrial";
  if (division === 40 || division === 41) return "utilities";
  if (division === 45) return "real-estate";
  if (/^505/.test(digits)) return "energy";
  if (division >= 50 && division <= 52) return "retail";
  if (division === 64 || division === 72) return "telecom";
  if (division >= 60 && division <= 63) return "transport";
  if (division >= 65 && division <= 67) return "financial";
  if (division === 70) return "real-estate";
  if (division === 85) return "health";
  return "other";
}

const PERU_SECTORS: Record<string, Sector> = {
  BANCOS: "financial",
  FINANCIERAS: "financial",
  SEGUROS: "financial",
  "AFP'S": "financial",
  MINERAS: "mining",
  "SERVICIOS PUBLICOS": "utilities",
  AGRARIO: "agro",
  AGRARIAS: "agro",
  PESQUERAS: "agro",
  INDUSTRIALES: "industrial",
  INMOBILIARIAS: "real-estate",
  DIVERSOS: "other",
};

/** Peru's regulator gives a coarse sector; refine it with the CIIU when it says "DIVERSOS". */
export function sectorForPeru(tipoSector: string, ciiu: string): Sector {
  const fromCiiu = sectorFromCiiuRev3(ciiu);
  const coarse = PERU_SECTORS[tipoSector.trim().toUpperCase()];
  if ((coarse === undefined || coarse === "industrial") && fromCiiu !== "other") return fromCiiu;
  return coarse ?? fromCiiu;
}
