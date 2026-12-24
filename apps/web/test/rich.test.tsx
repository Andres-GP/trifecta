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
