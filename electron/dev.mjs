/**
 * The desktop application from the source: `yarn dev:electron [--config detect.yaml]`.
 * The page changes in the open window; a change under electron/ opens it again.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import electron from "electron";
import { context } from "esbuild";
import { options } from "./build.mjs";

const PORT = process.env.PORT ?? "3000";
const site = `http://localhost:${PORT}`;
const next = spawn("node_modules/.bin/next", ["dev", "--hostname", "localhost", "--port", PORT], { stdio: "inherit" });
next.on("exit", (code) => finish(code ?? 1));

/** Ubuntu 24.04 and later: only an installed application may have the sandbox of Chromium. */
function sandboxIsRestricted() {
  try {
    return readFileSync("/proc/sys/kernel/apparmor_restrict_unprivileged_userns", "utf8").trim() === "1";
  } catch {
    return false;
  }
}
const switches = sandboxIsRestricted() ? ["--no-sandbox"] : [];

let desktop;
let ending = false;

function finish(code) {
  if (ending) return;
  ending = true;
  next.kill();
  desktop?.kill("SIGKILL");
  process.exit(code);
}
process.on("SIGINT", () => finish(0));
process.on("SIGTERM", () => finish(0));

function openWindow() {
  const child = spawn(electron, [...switches, ".", ...process.argv.slice(2)], {
    stdio: "inherit",
    env: { ...process.env, CLASSEQ_DEV: site },
  });
  desktop = child;
  // Closing the window ends the session; a restart has already put another in its place.
  child.on("exit", () => child === desktop && finish(0));
}

const answers = () => fetch(`${site}/monitor/`).then((response) => response.ok, () => false);
while (!(await answers())) await new Promise((resolve) => setTimeout(resolve, 300));

const watching = await context({
  ...options,
  plugins: [
    {
      name: "restart",
      setup(build) {
        build.onEnd(({ errors }) => {
          if (errors.length > 0) return;
          const old = desktop;
          if (!old) return openWindow();
          desktop = undefined;
          old.once("exit", openWindow);
          old.kill("SIGKILL");
        });
      },
    },
  ],
});
await watching.watch();
