import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "./theme-provider";
import { PLAN_CATALOG } from "@/lib/firebase/types";

const ROOT = process.cwd();

describe("Etapa V0 — Design System, Typography, Dual Theme & v1.0 Brand Foundation", () => {
  it("configures Fraunces, Plus Jakarta Sans, JetBrains Mono, and Light Linen + Dark Deep Forest tokens", () => {
    const css = readFileSync(resolve(ROOT, "src/app/globals.css"), "utf-8");

    expect(css).toContain("@custom-variant dark");
    expect(css).toContain('"Fraunces Variable"');
    expect(css).toContain('"Plus Jakarta Sans Variable"');
    expect(css).toContain('"JetBrains Mono Variable"');
    expect(css).toContain("--background: #f7f4ee;");
    expect(css).toContain("--primary: #1f4e42;");
    expect(css).toContain("--terracotta: #b86f49;");
    expect(css).toContain(".dark {");
    expect(css).toContain("--background: #0f1613;");
    expect(css).toContain("--primary: #52ad8f;");
  });

  it("bootstraps theme before first paint without flash using THEME_STORAGE_KEY", () => {
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain("document.documentElement.classList.add('dark')");
  });

  it("includes the new M + Psi emblem with terracotta accent dot in public/icon.svg", () => {
    const iconSvg = readFileSync(resolve(ROOT, "public/icon.svg"), "utf-8");
    expect(iconSvg).toContain("mentalistyBg");
    expect(iconSvg).toContain("d=\"M64 40V96\"");
    expect(iconSvg).toContain('fill="#DF9C6E"');
  });

  it("promotes Mentalisty to launch version 1.0.0 with launch plan labels", () => {
    const pkg = JSON.parse(
      readFileSync(resolve(ROOT, "package.json"), "utf-8"),
    ) as { version: string };
    expect(pkg.version).toBe("1.0.0");
    expect(PLAN_CATALOG.beta_free.name).toBe("Gratuito");
    expect(PLAN_CATALOG.solo_pro.name).toBe("Profissional");
  });
});
