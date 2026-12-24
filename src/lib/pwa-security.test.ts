import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const ROOT = process.cwd();

function readPngDimensions(relPath: string): { width: number; height: number } {
  const buf = readFileSync(resolve(ROOT, relPath));
  // Verify PNG magic signature
  expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(
    true,
  );
  // IHDR width & height at byte offsets 16 and 20
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe("v1.3 Fase 4 — PWA Icons, Manifest & LGPD-Strict Service Worker Audit", () => {
  it("ships crisp PNG icons with exact PWA & Apple Touch dimensions", () => {
    expect(readPngDimensions("public/icon-192.png")).toEqual({
      width: 192,
      height: 192,
    });
    expect(readPngDimensions("public/icon-512.png")).toEqual({
      width: 512,
      height: 512,
    });
    expect(readPngDimensions("public/icon-maskable-512.png")).toEqual({
      width: 512,
      height: 512,
    });
    expect(readPngDimensions("public/apple-touch-icon.png")).toEqual({
      width: 180,
      height: 180,
    });
  });

  it("declares standalone manifest with any + maskable PNG icons and shortcuts", () => {
    const m = manifest();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/painel");
    const icons = m.icons ?? [];
    expect(
      icons.some((i) => i.src === "/icon-192.png" && i.sizes === "192x192"),
    ).toBe(true);
    expect(
      icons.some(
        (i) =>
          i.src === "/icon-maskable-512.png" &&
          i.sizes === "512x512" &&
          i.purpose === "maskable",
      ),
    ).toBe(true);
    expect((m.shortcuts ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it("enforces LGPD-strict static-only Service Worker and no-cache Hosting header for /sw.js", () => {
    const sw = readFileSync(resolve(ROOT, "public/sw.js"), "utf-8");
    // Must reject non-GET, navigate mode, cross-origin, and sensitive public token routes
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain("url.origin !== self.location.origin");
    expect(sw).toContain('"/anamnese"');
    expect(sw).toContain('"/contrato"');
    expect(sw).toContain('"/escala"');
    expect(sw).toContain('url.pathname.startsWith("/_next/static/")');

    const firebaseJson = JSON.parse(
      readFileSync(resolve(ROOT, "firebase.json"), "utf-8"),
    ) as {
      hosting?: {
        headers?: Array<{
          source: string;
          headers: Array<{ key: string; value: string }>;
        }>;
      };
    };
    const swRule = (firebaseJson.hosting?.headers ?? []).find(
      (h) => h.source === "/sw.js",
    );
    expect(swRule).toBeDefined();
    expect(
      swRule?.headers.some(
        (h) => h.key === "Cache-Control" && h.value.includes("no-cache"),
      ),
    ).toBe(true);
  });
});
