import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("review G9: security headers promised by sad §8", () => {
  it("sends them on every path and hides X-Powered-By", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await (nextConfig.headers as () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>)();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    const value = (key: string) => rules[0].headers.find((h) => h.key === key)?.value;

    expect(value("X-Content-Type-Options")).toBe("nosniff");
    expect(value("X-Frame-Options")).toBe("DENY");
    expect(value("Referrer-Policy")).toBe("same-origin");
    expect(value("Strict-Transport-Security")).toMatch(/^max-age=\d{7,}/);
    const csp = value("Content-Security-Policy") ?? "";
    for (const directive of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) {
      expect(csp).toContain(directive);
    }
    expect(csp).not.toMatch(/https?:\/\//); // nothing is loaded from outside: no third-party hosts
    expect(csp).not.toContain("unsafe-eval"); // only the dev server gets it
  });
});
