import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Rich } from "@/components/rich";

describe("Rich", () => {
  it("turns **bold** into strong and never injects html", () => {
    const html = renderToStaticMarkup(<Rich text={"Gana **Copec** <b>x</b>\n* uno"} />);
    expect(html).toContain("<strong");
    expect(html).toContain("Copec</strong>");
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("**");
    expect(html).toContain("•");
  });
});

it("shows headings without the markdown marks", () => {
  const html = renderToStaticMarkup(<Rich text={"### Contexto\nTienes **10**"} />);
  expect(html).not.toMatch(/[#*]/);
  expect(html).toContain("Contexto</strong>");
});
