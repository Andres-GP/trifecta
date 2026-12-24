import { describe, expect, it } from "vitest";
import { niceName, pct } from "@/lib/country";

describe("formatting", () => {
  it("prints ratios that already come in percent", () => {
    expect(pct(17.5)).toBe("17,5 %");
    expect(pct(null)).toBe("—");
    expect(pct(62.1, 0)).toBe("62 %");
  });

  it("softens capitals but keeps legal forms and acronyms", () => {
    expect(niceName("SOCIEDAD MINERA CERRO VERDE S.A.A.")).toBe(
      "Sociedad Minera Cerro Verde S.A.A.",
    );
    expect(niceName("SQM")).toBe("SQM");
    expect(niceName("Falabella")).toBe("Falabella");
  });
});
