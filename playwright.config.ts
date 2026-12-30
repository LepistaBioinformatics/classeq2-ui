import { defineConfig } from "@playwright/test";

const web = process.argv.some((argument) => argument.includes("electron")) === false;

export default defineConfig({
  testDir: "e2e",
  workers: 2,
  reporter: "list",
  projects: [
    { name: "web", testMatch: "web.spec.ts", use: { browserName: "chromium", baseURL: "http://127.0.0.1:4173/classeq2-ui/" } },
    { name: "electron", testMatch: "electron.spec.ts" },
  ],
  webServer: web
    ? { command: "node e2e/serve.mjs", url: "http://127.0.0.1:4173/classeq2-ui/", reuseExistingServer: false }
    : undefined,
});
