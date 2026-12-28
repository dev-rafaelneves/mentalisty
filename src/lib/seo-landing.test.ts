import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { getSiteUrl } from "./site-url";

const ROOT = process.cwd();

describe("v1.4 Fase 1 — SEO, Open Graph, Robots/Sitemap Privacy & Landing Page Audit", () => {
  it("resolves canonical site URL cleanly, strips trailing slashes, and rejects localhost/non-HTTPS values", () => {
    const prev = process.env.NEXT_PUBLIC_APP_URL;
    try {
      delete process.env.NEXT_PUBLIC_APP_URL;
      expect(getSiteUrl()).toBe("https://mentalisty.web.app");

      process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
      expect(getSiteUrl()).toBe("https://mentalisty.web.app");

      process.env.NEXT_PUBLIC_APP_URL = "http://127.0.0.1:3000";
      expect(getSiteUrl()).toBe("https://mentalisty.web.app");

      process.env.NEXT_PUBLIC_APP_URL = "https://localhost:3000";
      expect(getSiteUrl()).toBe("https://mentalisty.web.app");

      process.env.NEXT_PUBLIC_APP_URL = "http://mentalisty.com.br";
      expect(getSiteUrl()).toBe("https://mentalisty.web.app");

      process.env.NEXT_PUBLIC_APP_URL = "not-a-valid-url";
      expect(getSiteUrl()).toBe("https://mentalisty.web.app");

      process.env.NEXT_PUBLIC_APP_URL = "https://mentalisty.com.br///";
      expect(getSiteUrl()).toBe("https://mentalisty.com.br");
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = prev;
    }
  });

  it("ships a valid 1200x630 PNG Open Graph image", () => {
    const buf = readFileSync(resolve(ROOT, "public/og-image.png"));
    expect(
      buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    ).toBe(true);
    expect(buf.readUInt32BE(16)).toBe(1200);
    expect(buf.readUInt32BE(20)).toBe(630);
  });

  it("blocks sensitive patient token routes and private app areas in robots() and excludes them from sitemap()", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    const disallow = Array.isArray(rules.disallow)
      ? rules.disallow
      : [rules.disallow];

    for (const blocked of [
      "/anamnese",
      "/contrato",
      "/escala",
      "/painel",
      "/agenda",
      "/pacientes",
      "/financeiro",
      "/configuracoes",
    ]) {
      expect(disallow).toContain(blocked);
    }
    expect(String(r.sitemap)).toMatch(/\/sitemap\.xml$/);

    const sm = sitemap();
    const urls = sm.map((entry) => entry.url);
    expect(urls.some((u) => u.endsWith("/"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/privacidade"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/termos"))).toBe(true);
    expect(urls.some((u) => u.includes("/anamnese"))).toBe(false);
    expect(urls.some((u) => u.includes("/contrato"))).toBe(false);
    expect(urls.some((u) => u.includes("/escala"))).toBe(false);
    expect(urls.some((u) => u.includes("/painel"))).toBe(false);
  });

  it("renders landing page as a Server Component with JSON-LD, v1.3 features, and zero outdated v1.0 copy", () => {
    const pageSrc = readFileSync(resolve(ROOT, "src/app/page.tsx"), "utf-8");
    expect(pageSrc.startsWith('"use client"')).toBe(false);
    expect(pageSrc).not.toContain("Mentalisty v1.0");
    expect(pageSrc).toContain("SoftwareApplication");
    expect(pageSrc).toContain("FAQPage");
    expect(pageSrc).toContain("PHQ-9");
    expect(pageSrc).toContain("Livro-Caixa");
    expect(pageSrc).toContain("Contrato");

    // Verify noindex metadata on all 3 public single-use token routes
    for (const route of ["anamnese", "contrato", "escala"]) {
      const layoutSrc = readFileSync(
        resolve(ROOT, `src/app/(public)/${route}/layout.tsx`),
        "utf-8",
      );
      expect(layoutSrc).toContain("index: false");
      expect(layoutSrc).toContain("follow: false");
    }
  });
});
