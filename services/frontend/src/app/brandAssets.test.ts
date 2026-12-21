import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Сверка с эталонами docs/branding/ — по sha256 вне пакета: тест не выходит за services/frontend.
const appDir = path.dirname(fileURLToPath(import.meta.url));
const packageDir = path.resolve(appDir, "../..");
const iconPath = path.join(appDir, "icon.svg");
const fullLogoPath = path.join(packageDir, "public/brand/logo_full.svg");

const TEXT_FILLS = ["#191746", "#592bb5"];

function readSvg(filePath: string): string {
  expect(existsSync(filePath)).toBe(true);
  const content = readFileSync(filePath, "utf8");
  expect(content.trimStart().startsWith("<svg")).toBe(true);
  expect(content.trimEnd().endsWith("</svg>")).toBe(true);
  return content;
}

describe("ассеты брендинга", () => {
  it("фавикон icon.svg — краткий знак с квадратным viewBox без надписи", () => {
    const icon = readSvg(iconPath);

    const viewBox = icon.match(/viewBox="([^"]+)"/)?.[1];
    expect(viewBox).toBeDefined();
    const [, , width, height] = viewBox!.trim().split(/\s+/).map(Number);
    expect(width).toBeGreaterThan(0);
    expect(width).toBe(height);

    for (const fill of TEXT_FILLS) {
      expect(icon).not.toContain(fill);
    }
    expect(icon.match(/<linearGradient\b/g)).toHaveLength(5);
    expect(icon.match(/<path\b/g)).toHaveLength(5);
  });

  it("полный логотип в public/brand содержит знак и надпись", () => {
    const fullLogo = readSvg(fullLogoPath);

    for (const fill of TEXT_FILLS) {
      expect(fullLogo).toContain(fill);
    }
    expect(fullLogo).toContain('aria-label="TeachLoom"');
  });

  it("стандартная заглушка favicon.ico удалена", () => {
    expect(existsSync(path.join(appDir, "favicon.ico"))).toBe(false);
  });
});
