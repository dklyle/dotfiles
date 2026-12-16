import { execFileSync } from "node:child_process";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const piStatusSuffix = /\s+\[(?:○|⏳|✓|⚠|×)\]$/u;

export default function (pi: ExtensionAPI) {
  const pane = process.env.TMUX_PANE;
  if (!pane) return;

  function disableAutomaticRename() {
    try {
      execFileSync("tmux", ["set-window-option", "-t", pane, "automatic-rename", "off"], {
        stdio: "ignore",
      });
    } catch {
      // Pi is no longer inside a live tmux pane.
    }
  }

  function setSessionPath(path?: string) {
    try {
      const args = ["set-option", "-p", "-t", pane, "@pi_session_file"];
      if (path) args.push(path);
      else args.push("");
      execFileSync("tmux", args, { stdio: "ignore" });
    } catch {
      // Pi is no longer inside a live tmux pane.
    }
  }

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

  pi.registerCommand("fork-window", {
    description: "Open a new tmux window with a fork of the current session",
    handler: async (_args, ctx) => {
      const sessionFile = ctx.sessionManager.getSessionFile();
      if (!sessionFile) {
        ctx.ui.notify("Cannot fork an ephemeral session.", "error");
        return;
      }

      const quote = (value: string) => `'${value.replaceAll("'", "'\\\"'\\\"'")}'`;
      const agentDir = process.env.PI_CODING_AGENT_DIR ?? `${process.env.HOME}/.pi/agent-cursor`;
      const command = `PI_CODING_AGENT_DIR=${quote(agentDir)} pi --fork ${quote(sessionFile)}`;
      const title = _args.trim();
      const tmuxArgs = ["new-window", "-c", process.cwd()];
      if (title) tmuxArgs.push("-n", title);
      tmuxArgs.push(command);

      try {
        execFileSync("tmux", tmuxArgs, {
          stdio: "ignore",
        });
      } catch {
        ctx.ui.notify("Could not open a tmux window for the session fork.", "error");
      }
    },
  });

  pi.on("session_start", (_event, ctx) => {
    disableAutomaticRename();
    setSessionPath(ctx.sessionManager.getSessionFile());
    setStatus("○");
  });
  pi.on("agent_start", () => setStatus("⏳"));
  pi.on("agent_settled", () => setStatus("✓"));

  pi.on("ui_prompt_start", () => setStatus("⚠"));
  pi.on("ui_prompt_end", (_event, ctx) => {
    setStatus(ctx.isIdle() ? "✓" : "⏳");
  });

  pi.on("session_shutdown", () => {
    clearStatus();
    setSessionPath();
  });
}
