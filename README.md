# CronExplain — Cron Expression Explainer & Next Runs for VS Code

Understand any cron expression at a glance: a plain-English explanation
plus the next scheduled runs. Everything runs locally.

## Features

- **Explain Cron Expression** — type (or select) an expression like `*/15 9-17 * * MON-FRI`
  and get an English description plus the next 10 runs
- Supports lists, ranges, steps, month/weekday names and aliases (`@daily`, `@weekly`, …)
- Prefills from your selection or the cron line under the cursor
- **Explain All Expressions in File (Pro)** — scan a whole crontab and explain every line
- **Export Next Runs as .ics (Pro)** — the next 20 runs as a calendar file you can import

## Free vs Pro

| Feature | Free | Pro |
|---|:---:|:---:|
| Explain one expression + next 10 runs | ✓ | ✓ |
| Explain all expressions in a file | — | ✓ |
| Export next runs as .ics | — | ✓ |

Pro is a one-time purchase licence sold through Gumroad:
<https://tabulane.gumroad.com/l/cronexplain-pro>. Buy the licence there,
then run **CronExplain: Activate License Key** and paste the key from your receipt.
The Marketplace listing itself never asks for your legal name or address.

## Commands

- `CronExplain: Explain Cron Expression`
- `CronExplain: Explain All Expressions in File (Pro)`
- `CronExplain: Export Next Runs as .ics (Pro)`
- `CronExplain: Activate License Key`
- `CronExplain: Show License Status`

Note: when both day-of-month and day-of-week are restricted, cron runs when
either matches (the standard OR rule) — CronExplain calls this out in its output.

## Privacy

- Everything runs on your machine.
- The only network request is license verification against Gumroad.
- The license key is stored in VS Code **SecretStorage**.
- Gumroad is the merchant of record; buyers see only the store/profile name
  and a support email.

## License & Terms

The source code in this repository is MIT licensed (see `LICENSE`).

Pro features are commercial software licensed to the purchaser through Gumroad:
one license key per purchaser (or per seat, where seat purchase is enabled),
for use on your own machines. Redistributing the packaged extension (.vsix),
sharing or reselling license keys, and removing copyright notices are not
permitted. Gumroad can revoke keys for purchases that are refunded or charged back.

## More from Tabulane

- [DataConvert](https://marketplace.visualstudio.com/items?itemName=tabulane.dataconvert) — Convert JSON, CSV, TSV and YAML locally.
- [MdTable](https://marketplace.visualstudio.com/items?itemName=tabulane.mdtable) — Format and convert Markdown tables.
- [EnvManager](https://marketplace.visualstudio.com/items?itemName=tabulane.envmanager-pro) — Mask and validate .env files.
- [RegexLab](https://marketplace.visualstudio.com/items?itemName=tabulane.regexlab) — Test regex, highlight matches and generate code.
- [PortDeck](https://marketplace.visualstudio.com/items?itemName=tabulane.portdeck) — See listening ports and free busy ports.
- [DriftGuard](https://marketplace.visualstudio.com/items?itemName=tabulane.driftguard) — Scan for leaked secrets and .env drift.
- [ReleaseNote](https://marketplace.visualstudio.com/items?itemName=tabulane.releasenote) — Generate release notes from git history.
- [AiCommitMate](https://marketplace.visualstudio.com/items?itemName=tabulane.aicommitmate) — Generate commit messages from your staged diff (BYOK AI).
- [ApiDeck](https://marketplace.visualstudio.com/items?itemName=tabulane.apideck-runner) — Run .http requests and inspect API responses.
- [LogLens](https://marketplace.visualstudio.com/items?itemName=tabulane.loglens-plus) — Filter, summarize and export log files.
- [TeamConfigSync](https://marketplace.visualstudio.com/items?itemName=tabulane.teamconfigsync) — Share and compare VS Code settings with your team.
- [UpdateRadar](https://marketplace.visualstudio.com/items?itemName=tabulane.updateradar) — Check npm dependencies against the registry.

All run locally, with optional Pro licenses via Gumroad.
