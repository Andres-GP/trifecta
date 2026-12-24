import { describe, expect, it } from "vitest";
import { clientKey, RateLimiter } from "@/lib/server/rate-limit";

describe("RateLimiter", () => {
  it("allows up to the limit per window, then says how long to wait", () => {
    let now = 0;
    const limiter = new RateLimiter(2, 60_000, () => now);
    expect(limiter.hit("a")).toBe(0);
    expect(limiter.hit("a")).toBe(0);
    expect(limiter.hit("a")).toBe(60);
    expect(limiter.hit("b")).toBe(0);
    now = 30_000;
    expect(limiter.hit("a")).toBe(30);
    now = 60_001;
    expect(limiter.hit("a")).toBe(0);
  });

  it("reads the client address", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("1.2.3.4");
    expect(clientKey(new Headers())).toBe("local");
  });
});
