import * as vscode from "vscode";
import {
  describeCron,
  extractCronExpressions,
  formatDateTime,
  nextRuns,
  parseCron,
  toICalendar,
  type CronSchedule,
} from "./cron";
import { LicenseManager } from "./license";

export function activate(context: vscode.ExtensionContext): void {
  const license = new LicenseManager(
    {
      get: (key) => context.secrets.get(key),
      store: (key, value) => context.secrets.store(key, value),
      delete: (key) => context.secrets.delete(key),
    },
    () => vscode.workspace.getConfiguration("cronexplain").get<string>("gumroadProductId", ""),
    fetch,
    () => vscode.workspace.getConfiguration("cronexplain").get<string>("allAccessProductId", "")
  );

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = "cronexplain.showLicenseStatus";
  context.subscriptions.push(statusBar);

  const refreshStatusBar = async (): Promise<void> => {
    statusBar.text = (await license.isPro()) ? "$(key) CronExplain Pro" : "$(key) CronExplain Free";
    statusBar.tooltip = "CronExplain license status";
    statusBar.show();
  };
  void refreshStatusBar();
  void license.recheckStored().then(refreshStatusBar, refreshStatusBar);

  const promptUpgrade = async (reason: string): Promise<void> => {
    const purchase = await vscode.window.showWarningMessage(reason, "Buy Pro", "Enter License Key");
    if (purchase === "Buy Pro") {
      await vscode.commands.executeCommand("cronexplain.openPurchasePage");
    } else if (purchase === "Enter License Key") {
      await vscode.commands.executeCommand("cronexplain.activateLicense");
    }
  };

  const requirePro = async (feature: string): Promise<boolean> => {
    if (await license.isPro()) return true;
    await promptUpgrade(`${feature} is a Pro feature.`);
    return false;
  };

  const prefillExpression = (editor: vscode.TextEditor): string => {
    const selected = editor.selection && !editor.selection.isEmpty
      ? editor.document.getText(editor.selection).trim()
      : "";
    if (selected && !selected.includes("\n")) return selected;
    const lineText = editor.document.lineAt(editor.selection.active.line).text;
    const found = extractCronExpressions(lineText)[0];
    if (found) return found.expression;
    return (context.globalState.get<string>("cronexplain.lastExpression")) ?? "*/15 9-17 * * MON-FRI";
  };

  const promptExpression = async (editor: vscode.TextEditor): Promise<string | undefined> => {
    const value = await vscode.window.showInputBox({
      title: "CronExplain",
      prompt: "Cron expression (minute hour day-of-month month day-of-week), or an alias like @daily",
      value: prefillExpression(editor),
      ignoreFocusOut: true,
      validateInput: (v) => (v.trim() ? undefined : "Expression is required."),
    });
    if (value !== undefined) {
      await context.globalState.update("cronexplain.lastExpression", value);
    }
    return value;
  };

  const parseOrReport = (expression: string): CronSchedule | undefined => {
    try {
      return parseCron(expression);
    } catch (err) {
      void vscode.window.showErrorMessage(
        `Invalid cron expression: ${err instanceof Error ? err.message : String(err)}`
      );
      return undefined;
    }
  };

  const openPreview = async (content: string): Promise<void> => {
    const doc = await vscode.workspace.openTextDocument({ content, language: "plaintext" });
    await vscode.window.showTextDocument(doc, { preview: true });
  };

  const explainText = (schedule: CronSchedule, runCount: number): string => {
    const runs = nextRuns(schedule, new Date(), runCount);
    const lines = [
      `Expression: ${schedule.expression}`,
      ``,
      describeCron(schedule),
      ``,
      `Next ${runs.length} run(s):`,
      ...runs.map((d, i) => `${i + 1}. ${formatDateTime(d)}`),
      ``,
    ];
    return lines.join("\n");
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("cronexplain.explainExpression", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        void vscode.window.showErrorMessage("Open a file first.");
        return;
      }
      const value = await promptExpression(editor);
      if (value === undefined) return;
      const schedule = parseOrReport(value);
      if (!schedule) return;
      await openPreview(explainText(schedule, 10));
    }),
    vscode.commands.registerCommand("cronexplain.explainFile", async () => {
      if (!(await requirePro("Explaining all expressions in a file"))) return;
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        void vscode.window.showErrorMessage("Open a crontab file first.");
        return;
      }
      const found = extractCronExpressions(editor.document.getText());
      if (found.length === 0) {
        void vscode.window.showInformationMessage("No cron expressions found in this file.");
        return;
      }
      const sections = found.map((entry) => {
        const schedule = parseCron(entry.expression);
        const runs = nextRuns(schedule, new Date(), 1);
        const next = runs.length ? formatDateTime(runs[0]) : "(none within 4 years)";
        return [
          `Line ${entry.line}: ${entry.expression}${entry.command ? `  # ${entry.command}` : ""}`,
          describeCron(schedule),
          `Next run: ${next}`,
          ``,
        ].join("\n");
      });
      await openPreview(sections.join("\n"));
    }),
    vscode.commands.registerCommand("cronexplain.exportIcs", async () => {
      if (!(await requirePro(".ics export"))) return;
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        void vscode.window.showErrorMessage("Open a file first.");
        return;
      }
      const value = await promptExpression(editor);
      if (value === undefined) return;
      const schedule = parseOrReport(value);
      if (!schedule) return;
      const runs = nextRuns(schedule, new Date(), 20);
      if (runs.length === 0) {
        void vscode.window.showWarningMessage("No runs found within the next 4 years.");
        return;
      }
      const uri = await vscode.window.showSaveDialog({
        defaultUri: vscode.Uri.joinPath(
          vscode.workspace.workspaceFolders?.[0]?.uri ?? vscode.Uri.file("/"),
          "cron-runs.ics"
        ),
        filters: { Calendar: ["ics"] },
      });
      if (!uri) return;
      await vscode.workspace.fs.writeFile(
        uri,
        new TextEncoder().encode(toICalendar(schedule, runs))
      );
      void vscode.window.showInformationMessage(`Saved ${uri.fsPath} (${runs.length} event(s))`);
    }),
    vscode.commands.registerCommand("cronexplain.openPurchasePage", async () => {
      const url = vscode.workspace.getConfiguration("cronexplain").get<string>("purchaseUrl", "").trim();
      if (!url) {
        void vscode.window.showWarningMessage(
          "The purchase URL is not configured yet. Set cronexplain.purchaseUrl (see LAUNCH_CHECKLIST.md)."
        );
        return;
      }
      await vscode.env.openExternal(vscode.Uri.parse(url));
    }),
    vscode.commands.registerCommand("cronexplain.activateLicense", async () => {
      const key = await vscode.window.showInputBox({
        title: "CronExplain Pro",
        prompt: "Paste the license key from your Gumroad receipt",
        password: true,
        ignoreFocusOut: true,
        validateInput: (value) => (value.trim() ? undefined : "License key is required."),
      });
      if (!key) return;
      const outcome = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "Verifying license on Gumroad...", cancellable: false },
        () => license.verify(key, true)
      );
      if (outcome.ok) {
        void vscode.window.showInformationMessage("CronExplain Pro is activated. Thank you!");
      } else {
        void vscode.window.showErrorMessage(`Activation failed: ${outcome.reason}`);
      }
      await refreshStatusBar();
    }),
    vscode.commands.registerCommand("cronexplain.deactivateLicense", async () => {
      await license.deactivate();
      await refreshStatusBar();
      void vscode.window.showInformationMessage("License key removed from this installation.");
    }),
    vscode.commands.registerCommand("cronexplain.showLicenseStatus", async () => {
      if (await license.isPro()) {
        const state = await license.getState();
        void vscode.window.showInformationMessage(
          `CronExplain Pro is active.${state ? ` Verified at ${state.verifiedAt}.` : ""}`
        );
      } else {
        await promptUpgrade("CronExplain is running in Free mode.");
      }
    })
  );
}

export function deactivate(): void {
  // Nothing to dispose manually; SecretStorage persists the license.
}
