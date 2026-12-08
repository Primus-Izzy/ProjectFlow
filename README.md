# ProjectFlow

**Simple project planning in Google Sheets: tasks with dependencies, the critical path, a Gantt chart, team workload and milestones.**

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy)
Repository: <https://github.com/Primus-Izzy/ProjectFlow> · Website: <https://primus-izzy.github.io/ProjectFlow/>

ProjectFlow is a Google Sheets editor add-on for small teams and individual project managers. Your
tasks, team and milestones live in ordinary sheets; a sidebar creates tasks, tracks progress, works
out the critical path and draws a Gantt chart.

## Features

- **Project setup**: creates the `Tasks`, `Team`, `Milestones` and `Project Dashboard` sheets with headers, drop-down lists for status and priority, date formats, and a few rows marked "Example" (dated around today) that show how to fill them in. Existing sheets are never overwritten, and running setup again changes nothing.
- **Tasks**: name, description, assignee, start and end dates, duration (a formula that follows your edits), status, priority, progress and dependencies. Create tasks from the sidebar or type them into the sheet. Task IDs (`TSK001`, ...) are never reused, even after you delete rows.
- **Progress tracking**: a slider and a status menu per task. Reaching 100% completes a task, choosing Completed sets 100% and Not Started 0%; On Hold and Cancelled tasks keep their status while you adjust progress.
- **Dependencies**: each task lists the tasks it waits on (finish-to-start). Unknown IDs are refused, and the **Edit Dependencies** form refuses a task waiting on itself or a loop, naming the tasks on the loop. Each task shows what it is waiting for and warns when it is planned to start before a task it depends on ends.
- **Critical path**: the Plan tab shows how many days the project takes when every task starts as soon as what it waits on is finished, which tasks have zero slack (delay one and the project slips) and how much slack the others have, plus every dependency problem found. **Critical Path Report** writes the earliest and latest start and finish and the slack of every task to a `Critical Path` sheet. Cancelled tasks are left out.
- **Gantt chart**: a stacked bar chart on the `Gantt Chart` sheet, one bar per task from its start date to its end date, with the critical path in red, next to a table with each task's offset, dates, duration, assignee, status and progress. Days are counted on the calendar, so daylight-saving changes do not shift the bars.
- **Dashboard**: total, completed, in-progress and overdue tasks, average progress (cancelled tasks excluded), tasks due in the next 7 days, and your milestones with days left or an overdue flag. The `Project Dashboard` sheet shows the totals with formulas.
- **Workload**: the Team tab shows each member's open, in-progress and overdue tasks and their workload against the capacity you set (add members from the sidebar); the Plan tab shows open, done, overdue and cancelled tasks and open days per assignee, including unassigned work.
- **Filters**: show open, overdue, completed or all tasks, by assignee.
- **Safe with your data**: text you type that looks like a formula, a number or a date (`=1+1`, `007`) is stored as text, and the generated `Gantt Chart` and `Critical Path` sheets are only rebuilt without asking when ProjectFlow created them.

## Install

**Google Workspace Marketplace:** coming soon.

### Try it from source

**(a) Without any tools**

1. Create a new Google Sheets spreadsheet.
2. Open **Extensions > Apps Script**.
3. In **Project Settings** (gear icon), tick **Show "appsscript.json" manifest file in editor**.
4. For every file in [`src/`](src/), create a file with the same name in the editor and paste its contents: `Code.gs` (script file), `appsscript.json` (replace the existing one) and `sidebar` (**+ > HTML**, enter the name without `.html`).
5. Save, then reload the spreadsheet. The menu appears under **Extensions** (as **ProjectFlow** once installed as an add-on; a script added this way may show it under the project's name).
6. The first time you use a menu item, Google asks you to authorize the script.

**(b) With [clasp](https://github.com/google/clasp)** (Node.js 20 or later)

1. Turn on the Apps Script API at <https://script.google.com/home/usersettings>.
2. In this folder run:
   ```bash
   npm install
   npm run deploy -- login
   npm run deploy -- setup
   npm run deploy -- push
   ```
3. Open the project (`npm run deploy -- open`, or <https://script.google.com>) and choose **Deploy > Test deployments > Install**, then open a spreadsheet and use **Extensions > ProjectFlow**.

## Usage

1. **Extensions > ProjectFlow > Setup Project** creates the project sheets. Rows whose names start with "Example" show the format; edit or delete them. If the spreadsheet already has a `Tasks`, `Team` or `Milestones` sheet with other data, setup stops and asks you to rename it. Setup never resets a project: to start over, delete the ProjectFlow sheets and run it again.
2. **Open Project Manager** opens the sidebar:
   - **Dashboard**: project totals, average progress, tasks due this week and milestones. **Create Gantt Chart** and **Setup Project** are here too.
   - **Tasks**: every task with its dates, duration, assignee, dependencies, warnings and progress. Move the slider or pick a status to update a task; filter by status or person.
   - **Plan**: the critical path and the slack of every task, dependency problems, **Edit Dependencies** (pick a task, tick the tasks it waits for, **Save Dependencies**), workload by assignee, **Draw Gantt Chart** and **Write Critical Path Sheet**.
   - **Create**: enter a name, dates (end on or after start), an optional assignee, a priority and dependencies (task IDs such as `TSK001`). IDs are assigned automatically.
   - **Team**: each person's open, in-progress and overdue tasks and workload. Add people with an optional capacity (how many open tasks they can handle).
3. **Create Gantt Chart** (menu, Dashboard or Plan tab) draws the chart on the `Gantt Chart` sheet and **Critical Path Report** writes the `Critical Path` sheet. Run them again after changes; they replace their previous output. If you made a sheet with one of these names yourself, ProjectFlow asks before replacing it.
4. **Update Progress** opens the sidebar on the Tasks tab.
5. You can edit the sheets directly (keep the header rows). Milestones are added in the `Milestones` sheet.

Dates use the spreadsheet's time zone (**File > Settings > Time zone**).

## Permissions

| Scope | Why |
|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | Create and update the project sheets (tasks, team, milestones, dashboard, Gantt chart and critical path report) in the spreadsheet where you use the add-on. No other files. |
| `https://www.googleapis.com/auth/script.container.ui` | Show the ProjectFlow menu, sidebar and messages inside Google Sheets. |

## Privacy

ProjectFlow works only with the spreadsheet you use it in. All tasks, team members and milestones are stored in that spreadsheet's sheets; the counter that keeps task and member IDs unique is stored in the spreadsheet's document properties. The add-on calls no external services, sends no data outside your Google account and its sidebar loads no third-party resources.

## Development

```bash
npm install
npm test          # static checks, runtime smoke tests and unit tests (node:test)
npm run test:ui   # renders the sidebar in headless Chromium and clicks through it
npm run check     # readable static-check report
```

`npm run test:ui` needs Chromium for Playwright: `npx playwright install chromium`.

Layout:

- `src/` - the add-on: `Code.gs` (server code), `sidebar.html` and `appsscript.json`.
- `test/` - static, smoke and unit tests (`projectflow.test.mjs`), run against an in-memory Apps Script mock.
- `test-ui/` - browser tests, including a full setup, progress, task, team, Plan tab and Gantt flow.
- `tools/` - the Apps Script mock (`gas-mock`), the static checker, the browser harness and the clasp deploy helper (synced from the shared tooling; do not edit here).
- `specs/` - the original design documents. They describe a much larger long-term vision; this README describes what the add-on does today.

See [TESTING.md](TESTING.md) for the test report and [CHANGELOG.md](CHANGELOG.md) for changes.

## Contributing

Issues and pull requests are welcome on GitHub: <https://github.com/Primus-Izzy/ProjectFlow/issues>. Please run `npm test` and `npm run test:ui` before opening a pull request.

## License

MIT - see [LICENSE](LICENSE).
