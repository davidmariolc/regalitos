// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { siteUrl } from "./site-url";

afterEach(() => vi.unstubAllEnvs());

test("Vercel Preview usa el origen de su rama cuando SITE_URL no está configurado", () => {
  vi.stubEnv("SITE_URL", "");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_BRANCH_URL", "regalitos-git-qa.example.test");
  vi.stubEnv("VERCEL_URL", "regalitos-build.example.test");
  expect(siteUrl()?.origin).toBe("https://regalitos-git-qa.example.test");
});

test("producción usa su origen configurado y nunca selecciona un dominio de Preview", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_BRANCH_URL", "regalitos-git-qa.example.test");
  vi.stubEnv("SITE_URL", "");
  expect(siteUrl()).toBeNull();
  vi.stubEnv("SITE_URL", "https://regalitos.example.test");
  expect(siteUrl()?.origin).toBe("https://regalitos.example.test");
});
