import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  outputDir: "test-results-webkit",
  projects: [{ name: "mobile", use: { ...devices["iPhone 13"], defaultBrowserType: "webkit" } }],
});
