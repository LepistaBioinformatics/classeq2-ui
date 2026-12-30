import { pathToFileURL } from "node:url";
import { build } from "esbuild";

export const options = {
  entryPoints: ["electron/main.ts", "electron/preload.ts"],
  outdir: "dist-electron",
  outExtension: { ".js": ".cjs" },
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) await build(options);
