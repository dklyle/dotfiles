import { execFileSync } from "node:child_process";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const piStatusSuffix = /\s+\[(?:○|⏳|✓|⚠|×)\]$/u;

export default function (pi: ExtensionAPI) {
  const pane = process.env.TMUX_PANE;
  if (!pane) return;

  function windowName(): string | undefined {
    try {
      return execFileSync(
        "tmux",
        ["display-message", "-p", "-t", pane, "#{window_name}"],
        { encoding: "utf8" },
      ).trimEnd();
    } catch {
      return undefined;
    }
  }

  function renameWindow(name: string) {
    try {
      execFileSync("tmux", ["rename-window", "-t", pane, name], {
        stdio: "ignore",
      });
    } catch {
      // Pi is no longer inside a live tmux pane.
    }
  }

  function setStatus(icon: string) {
    const current = windowName();
    if (current === undefined) return;

    renameWindow(`${current.replace(piStatusSuffix, "")} [${icon}]`);
  }

  function clearStatus() {
    const current = windowName();
    if (current !== undefined) {
      renameWindow(current.replace(piStatusSuffix, ""));
    }
  }

  pi.on("session_start", () => setStatus("○"));
  pi.on("agent_start", () => setStatus("⏳"));
  pi.on("agent_settled", () => setStatus("✓"));

  pi.on("ui_prompt_start", () => setStatus("⚠"));
  pi.on("ui_prompt_end", (_event, ctx) => {
    setStatus(ctx.isIdle() ? "✓" : "⏳");
  });

  pi.on("session_shutdown", clearStatus);
}
