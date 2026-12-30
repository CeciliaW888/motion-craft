import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// Look up the current package at launch time. Windows Store updates change the
// installation directory, and the separate npm build may list older models.
export function resolveCodex({
  platform = process.platform,
  appData = process.env.APPDATA,
  exists = existsSync,
  query = execFileSync,
} = {}) {
  if (platform === "win32") {
    const powershell = path.win32.join(
      process.env.SystemRoot || "C:\\Windows",
      "System32/WindowsPowerShell/v1.0/powershell.exe",
    );
    let location;
    try {
      location = query(
        powershell,
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation",
        ],
        {
          encoding: "utf8",
          timeout: 8000,
          windowsHide: true,
          stdio: ["ignore", "pipe", "ignore"],
        },
      ).trim();
    } catch {
      // Get-AppxPackage may be unavailable on non-Store installations.
    }
    if (location && path.win32.isAbsolute(location)) {
      const desktop = path.win32.join(location, "app/resources/codex.exe");
      if (exists(desktop)) return { command: desktop, args: [] };
    }
  }
  if (appData) {
    const npm = path.join(
      appData,
      "npm/node_modules/@openai/codex/bin/codex.js",
    );
    if (exists(npm)) return { command: process.execPath, args: [npm] };
  }
  throw Error("Install Codex Desktop or the Codex CLI to run the agent.");
}
