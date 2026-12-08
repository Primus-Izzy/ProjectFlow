# ProjectFlow test report

Version 1.1.0, last tested 2026-12-02 (every suite re-run after the final sync of the shared tooling).

## How this version was made

Two improvement efforts started from the same January 2026 code: the owner's remediation of August 2026 (the owner's latest version, which added task dependencies, the critical path method, a Plan tab with a dependency editor, workload by assignee, a stacked bar Gantt chart, a Critical Path Report, a formula-injection guard and task IDs that are never reused) and our January review (25 bugs, listed below). This version starts from the owner's files (`Code.gs`, `sidebar.html`, `appsscript.json`; the owner has no `.kiro/specs`, so `specs/` is kept). Every bug from our review was checked against the owner's code, and our fixes and features were ported where they were still missing.

Line numbers in the tables below refer to the owner's version (`/home/user/gsheet/ProjectFlow/`, August 2026). "Reproduced" means the symptom was shown by running the owner's code in the Apps Script mock (or, for the sidebar, in headless Chromium).

## How it was tested

| Layer | Command | What it does | Result |
|---|---|---|---|
| Static checks | `npm run check` (also part of `npm test`) | Parses server and client code, checks every `google.script.run` target, menu handler and HTML file, typechecks Apps Script calls against the official typings, compares manifest scopes with the code, inline handlers and unescaped `innerHTML`. | 0 errors, 0 warnings |
| Runtime smoke tests | `npm test` (`test/smoke.test.mjs`) | Loads the code in the Apps Script mock, builds the menu in `AuthMode.NONE` and `FULL`, runs `onInstall` and every menu item, alone and one after another. | pass |
| Unit tests | `npm test` (`test/projectflow.test.mjs`) | 14 tests through the mock runtime (list below). | 14/14 pass (`npm test`: 28 tests, 28 pass) |
| Browser flows | `npm run test:ui` (`test-ui/sidebar-flows.test.mjs`) | Drives the sidebar in headless Chromium at 300 px with `google.script.run` wired to the server code through every tab; fails on page errors, browser dialogs and return values `google.script.run` could not deliver. | 2/2 pass |
| Generic browser test | `npm run test:ui` (`test-ui/ui.test.mjs`) | Fills fields and clicks every visible button on a spreadsheet without project sheets. | pass (`npm run test:ui`: 4 tests, 4 pass) |
| Owner's checkers | 24 checkers from the owner's `tools/` run on the final `src/` | See "The owner's checkers" below. | all clean |

The critical path figures asserted in the tests were worked out by hand from the network in the owner's `logic.js` (A 3 days, then B 5 and C 1, then D 2: 10 days, A-B-D critical, C 4 days of slack), here with real date cells in a New York spreadsheet so that B runs over the daylight-saving change of 2026-03-08.

## Our January bugs, checked against the owner's version

Of the 25 bugs, the owner had fixed 6 (#4, 5, 8, 9, 15, 21), 5 were partly fixed (#1, 3, 6, 13, 18) and 14 were still present.

| # | January finding | In the owner's version | Decision |
|---|---|---|---|
| 1 | Setup Project erased any existing `Tasks`, `Team`, `Milestones` or `Project Dashboard` sheet | Partly fixed: `confirmDestructiveSetup_` asks first (`Code.gs:66-70`), but Yes still erases every sheet (`clear()` at `Code.gs:97`, `164`, `201`, `244`) and replaces it with sample rows; the `Project Dashboard` sheet is cleared without being listed in the question; a `Tasks` sheet of other data (for example another add-on's, the overlap named in the owner's DEEP_AUDIT.md) is erased the same way (reproduced) | Fixed: our non-destructive setup is ported. It only creates missing sheets, adds missing columns to existing ProjectFlow sheets, and stops with a message, before creating anything, when a sheet with one of these names holds other data. Nothing is erased, so there is nothing to confirm and `confirmDestructiveSetup_` was removed |
| 2 | `getTasks` returned `Date` objects, which `google.script.run` turns into `null` | Still present (`Code.gs:357-383`): the Tasks tab stays on "Loading tasks..." with a page error once tasks have dates (reproduced in Chromium) | Fixed: plain data with `yyyy-MM-dd` dates and labels in the spreadsheet's time zone |
| 3 | Progress stored two ways (sample rows 100 and 75 in a `0%` column, shown as 10000%) | Partly fixed: new sample rows are fractions (`Code.gs:112-131`, with a comment naming the convention); sheets from version 1.0 still read 75 as 7500% (`Code.gs:498`, `sidebar.html:905`) | Kept their seed fix and comment; values above 1 are read as whole percentages |
| 4 | Help showed literal `\n` | Fixed | Kept (the text now also explains how to start) |
| 5 | Task IDs were "TSK" plus 3 random digits | Fixed: `nextRecordId_` takes the highest ID in the sheet or ever issued, plus one (`Code.gs:1244-1266`) | Kept their generator: unlike ours it never reissues the ID of a deleted row (the WAVES.md check). It now runs under the document lock, and also numbers team members and the example rows |
| 6 | No validation: end before start accepted with a positive duration (`Math.abs`), unnamed tasks, any status or priority | Partly fixed: dependencies are validated (`Code.gs:307-325`); an end date before the start is stored with a duration of 12 (`Code.gs:1276`), an empty name with empty dates is stored as two Invalid Date cells and a `NaN` duration, and status "Blocked", priority "Urgent" and progress 700 are stored (`Code.gs:338-340`) (reproduced) | Fixed: server-side validation with clear messages; the owner's dependency check and message are kept |
| 7 | `new Date('2026-03-10')` is midnight UTC, so dates were saved a day early west of UTC | Still present (`Code.gs:335-336`): saved as Mar 9 in New York; the sample rows, `new Date('2024-01-01')`, show Dec 31, 2023 (reproduced) | Fixed: dates are parsed in the spreadsheet's time zone |
| 8 | "Create Gantt Chart" copied six columns into a table | Fixed: a stacked bar chart (`generateGanttChart`) | Kept, with the fixes and additions below |
| 9 | Create Gantt Chart from the menu gave no feedback | Fixed (`generateGanttChartFromMenu`) | Kept; the chart sheet is now also shown |
| 10 | Updating an unknown task reported success; progress was not checked | Still present (`Code.gs:392-417`): TSK404 reports success, 150% is stored as 1.5 (reproduced) | Fixed: "Task not found" and a 0-100 check |
| 11 | Choosing a status overwrote the progress (In Progress 50%, On Hold 0%) | Still present (`sidebar.html:1078`) | Fixed: only Completed (100%) and Not Started (0%) change the progress; the rules run on the server |
| 12 | The summary read fixed columns, counted a task due today and cancelled tasks as overdue, and averaged cancelled tasks | Still present (`Code.gs:481-498`): a task due today and a cancelled task give "2 overdue"; with the columns in another order the completed task is not counted (reproduced) | Fixed: columns found by header, overdue means before today, cancelled tasks excluded |
| 13 | Team "Active Tasks" were static sample numbers; "Workload %" divided by constants hidden in formulas | Partly fixed: the Plan tab counts workload from the tasks (`workloadByAssignee_`), but the Team tab still shows the static numbers and formulas (`Code.gs:170-183`, `sidebar.html:982-992`) | Fixed: the Team tab computes open, in-progress and overdue tasks live and compares them with a Capacity column |
| 14 | "Update Progress" only showed a message | Still present (`Code.gs:1284-1289`) | Fixed: opens the sidebar on the Tasks tab |
| 15 | `createAddonMenu('ProjectFlow')` passed an argument | Fixed | Kept |
| 16 | Formats and drop-down lists covered rows 2-101 only | Still present (`Code.gs:137-148`, `189`, `225-228`) | Fixed: every row of the sheet |
| 17 | Dashboard formulas counted cancelled tasks as overdue and in the average | Still present (`Code.gs:266-267`) | Fixed; a Cancelled count was added |
| 18 | Sample rows dated January 2024, real-looking `@company.com` addresses, not marked as examples | Partly fixed (progress only); also a sample milestone depends on TSK004 and TSK005, which do not exist (`Code.gs:116-131`, `180-183`, `217-219`) | Fixed: rows marked "Example", dated around today, `@example.com` addresses, example dependencies that point at the example tasks |
| 19 | Tabs relied on the global `event` object | Still present (`sidebar.html:606`) | Fixed: tabs found by data attribute |
| 20 | A status or priority that is not text crashed the task list | Still present (`sidebar.html:907-908` call `.toLowerCase()` on raw cell values; hidden behind #2) | Fixed: values are normalized on the server |
| 21 | Task and member data inserted into `innerHTML` unescaped | Fixed (`escapeHtml`) | Kept; the task list also uses event delegation instead of inline handlers carrying data |
| 22 | Dates shown with `toLocaleDateString()` of UTC dates; default dates from `toISOString()` | Still present (`sidebar.html:591-592`, `922`) | Fixed: labels and defaults come from the server in the spreadsheet's time zone |
| 23 | Dashboard errors only reached the console; update errors used `alert()` | Still present (`sidebar.html:868`, `1068-1090`); results also disappeared after 3 to 5 seconds (`sidebar.html:1137`, `1146`) | Fixed: messages are shown in the sidebar and stay until the next action |
| 24 | Creating a task required an assignee; the status menu lacked Cancelled | Still present (`sidebar.html:1029`, `939-943`) | Fixed: assignee optional, all five statuses |
| 25 | The Milestones sheet was never shown | Still present | Fixed: milestones with days left and overdue flags on the Dashboard tab |

## New bugs found in the owner's version

| # | Where | Symptom | Fix |
|---|---|---|---|
| 1 | `Code.gs:562-563`, `1042-1043` | Durations and Gantt offsets floor a millisecond difference, so a task across the spring daylight-saving change loses a day: Mar 1-10 in New York counted 9 days, the project 11 instead of 12 days, and later bars started a day early (reproduced) | Counted in calendar days (`yyyy-MM-dd` keys in the spreadsheet's zone) |
| 2 | `Code.gs:822-838` | Workload by assignee counted a task due today as overdue (midnight compared with the current time) and cancelled tasks as open work; "Ann" and "ann" were two people (reproduced) | Overdue means before today; cancelled tasks counted separately; names matched regardless of case |
| 3 | `Code.gs:669-815`, `1011` | Cancelled tasks were planned: they lengthened the project, could be on the critical path, held up the tasks waiting on them, and were drawn in the Gantt chart | Left out of the plan, the chart and the report (and counted in their messages); the dependency editor still refuses a loop through a cancelled task |
| 4 | `sidebar.html:638`, `656`; `Code.gs:729` | With a dependency loop the Plan tab said "Fix the loop in the Edit Dependencies section below", but the editor's task list came from the schedule, which is empty when there is a loop: no task could be picked (reproduced in Chromium) | `getProjectPlan` returns every task's dependencies separately; the editor also lists IDs that will be dropped on save |
| 5 | `Code.gs:718-720` | The loop message named every task that waits on a loop as part of it ("circular dependency involving: TSK001, TSK002, TSK003" when TSK003 only waits on the loop) | Only tasks that can reach themselves are named |
| 6 | `Code.gs:1244-1266`, `902-953` | The ID counter and dependency edits were read and written without a lock, so two people creating tasks at the same moment could get the same ID | Both run under the document lock |
| 7 | `Code.gs:36` | The sidebar asked for 400 px; Sheets sidebars are always 300 px | Removed; the layout is designed for 300 px (five tabs fit) |
| 8 | `Code.gs:1294` | `include()` was never used | Removed |
| 9 | `Code.gs:86`, `350`, `385`, `416`, `451`, `512`, `891`, `952`, `1092`, `1172` | Errors reached the user as "Error: ..." (`error.toString()`) | The message only |

## Features ported from our January review

- Non-destructive setup (see #1) with labelled example rows dated around today, a `Capacity (tasks)` column for new Team sheets, and Duration (Days) as a formula for every task so it follows date edits.
- Task list: filters (open, overdue, completed, all; by person), overdue flags, all five statuses, and per-task dependency warnings (waiting for an unfinished task, starting before a dependency ends, an unknown ID). A cancelled dependency no longer holds a task up.
- Dashboard: tasks due in the next 7 days, average progress without cancelled tasks, milestones with days left; the `Project Dashboard` sheet's formulas exclude cancelled tasks and count them.
- Team tab: Add Team Member form with validation, live workload against capacity.
- Server-side validation and progress/status rules, a document lock around every change, in-panel messages, buttons disabled while working, and **Update Progress** opening the Tasks tab (the sidebar can open on any tab).
- Typed text is stored as text (`asText_`): a task named `=1+1`, an assignee `007` or a description that looks like a date are kept as typed. The owner's `sanitizeCellValue_` guard is kept and now applied to every row ProjectFlow appends.

Not ported: our cell-grid Gantt timeline (one column per day, week or month, bars shaded by progress, overdue tasks in red, today's column, milestone diamonds, dependency notes). The owner replaced the table with a real stacked bar chart, which their FEATURE_ROADMAP.md asked for ("a real Gantt using a stacked bar chart rather than a formatted table") and which they verified in Google Sheets (LIVE_TEST_FINDINGS.md); both would need the same `Gantt Chart` sheet. From our version the chart table gained a Progress column, and the critical path is now drawn in red; dependency problems are listed in the Plan tab and the task list, milestones on the Dashboard.

## The owner's features

All kept and tested: dependencies validated on create, the critical path method (Plan tab, Critical Path Report sheet and menu item), the dependency editor with its loop check on a trial copy, the dependency problems list (loops, self-references, unknown IDs, tasks planned to start before what they wait on finishes), workload by assignee, the stacked bar Gantt chart (white offset series, chart replaced on every run), the confirmation before a generated sheet is rebuilt over content ProjectFlow did not write, the menu wrappers that report results, the formula-injection guard, task IDs that are never reused, `getUiSafe_` and `userTimeZone_`.

Changed in their features: the Gantt chart splits the duration into a "Not critical" and a "Critical path" series (green and red; the title says so) and its table has Duration, Progress and Status columns; offsets and durations are calendar days; cancelled tasks are left out of the plan (new bugs 1 and 3); the menu's chart and report sheets are shown when they are written.

Removed: setup's erase-and-reseed path and its confirmation (`confirmDestructiveSetup_`, the four `setup*Sheet` functions) because setup must not lose data when it runs twice; to start over, delete the ProjectFlow sheets and run Setup Project. Also `calculateDuration` (it hid an end date before the start with `Math.abs`; the Duration column is a formula), `toDate_` (it read text dates as UTC; dates are read as calendar days), `include()` and `setWidth(400)`.

## What the tests cover

Unit tests (`test/projectflow.test.mjs`):

1. Setup creates the four sheets with headers, labelled example rows dated around today, fractional progress, Duration formulas, example dependencies and milestones that point at real tasks, drop-downs to the last row, `Project Dashboard` formulas that leave out cancelled tasks and count them; running it again changes nothing and asks nothing; IDs given to the example rows are not issued again.
2. Setup with a foreign `Tasks` sheet (menu, answering Yes to everything) erases and creates nothing; an older Team sheet is kept and gains the Capacity column; an existing `Project Dashboard` is left alone; Setup Project twice from the menu keeps edited data.
3. `createTask`: eight kinds of invalid input (nothing written), the owner's dependency message, dates in the spreadsheet's zone, `=HYPERLINK(...)` and `007` stored as text, the Duration formula, 25 unique IDs counting up from TSK518, and no reuse after deleting the last row.
4. `getTasks`: plain data (no `Date`), a task due today is not overdue, completed and cancelled tasks never are, 1.0 whole percentages, dependency warnings, a cancelled dependency, a number typed as priority.
5. Progress and status rules: 100% completes, Completed sets 100%, Not Started 0%, On Hold kept, In Progress keeps the progress, case-insensitive IDs, unknown task, invalid values change nothing.
6. Dashboard summary with a cancelled task and a task due today, average progress, due this week, milestones sorted with days left; columns in another order; missing and header-only sheets.
7. Team: validation, duplicate names, live workload (case-insensitive names, cancelled tasks not open), member IDs not reused after a deletion, formula-looking role stored as text.
8. Critical path on the owner's `logic.js` network with date cells across daylight saving: B lasts 5 days, project 10 days, path A-B-D, C 4 days of slack, the cancelled task left out without delaying D, a schedule violation, an unknown ID and a self-reference.
9. Workload by assignee (due today, overdue, cancelled, unassigned, case-insensitive names); with a loop the plan reports exactly the loop and the editor still lists every task.
10. `setTaskDependencies`: unknown task and ID, self-reference, loop, loop through a cancelled task, nothing written on refusal, saving and clearing.
11. Gantt chart: message, table, calendar-day offsets and lengths across daylight saving, critical and other durations, one BAR chart with the four-column range and colours, regenerating keeps one chart, a hand-made `Gantt Chart` sheet is asked about and kept when the answer is No.
12. Critical Path Report: message, rows with durations, earliest start and finish, slack; loop messages name only the tasks on the loop; a hand-made `Critical Path` sheet is asked about (kept on No, replaced on Yes) and ProjectFlow's own report is rebuilt without asking.
13. Friendly messages for empty and missing sheets from every server function.
14. Menu items: Help line breaks, Create Gantt Chart before and after setup, setup message, Critical Path Report, Update Progress opening the Tasks tab, no sidebar width.

Browser flows (`test-ui/sidebar-flows.test.mjs`): the page and the five tab labels fit 300 px; Setup Project; dashboard totals and milestones; task filters, dependency warnings and all five statuses; progress slider and status menu; adding a member with HTML in the name (shown as text); creating a task with an assignee and a dependency; workload; the Plan tab's critical path and workload; saving dependencies; a loop refused; Draw Gantt Chart and Write Critical Path Sheet; a loop typed into the sheet shown and fixed from the editor; Create Gantt Chart on the dashboard; Update Progress opening the Tasks tab; the sidebar opened on the Plan tab.

## The owner's checkers

Run from a copy of the owner's `tools/` on the final `src/` laid out as `layout/ProjectFlow/`:

| Checker | Result |
|---|---|
| wiring, callgraph, apisig, honesty, scopes, addon, tz, stub, dead, xss, smoke, ux | 0 findings |
| run | 8 functions executed, 0 errors; survives a second setup |
| idtest | 1 generator (`generateTaskId`) proved unique, including after deleted rows |
| crud | 1 verified write (`addTeamMember`), 0 problems; `createTask` "rejected" because the harness cannot guess its required fields (validation working) |
| silent, formula, blast | 3 menu items / 2 transforms / 1 transform, 0 problems |
| logic | 11 critical-path invariants held, 0 broken |
| injection | 8 payloads stored as text, 0 live formulas |
| undo, preview, locale, finance | nothing applicable to ProjectFlow (0 cases) |
| fix-labels `--dry` | would fix 0 labels |

Where the checkers differ: `crud.js` calls every function whose name starts with "add" or "create" and takes one argument, so it first picked the private helper `addDependencyInfo_`; it was renamed `annotateDependencies_`. Our static checker has no dead-code or CRUD rules; the owner's checkers found nothing ours missed after that rename.

## Mock notes

- No mock change or workaround was needed for ProjectFlow. The mock's spreadsheet time zone (America/New_York) is used for the daylight-saving cases, with date cells created at New York midnight in the tests.
- The owner's mock returns `{}` from the chart builder's methods (noted for LoanWise); none of the owner's checkers calls `generateGanttChart`, so this did not affect any result. Our mock records the chart, which the unit test inspects.

## Known limitations

- Task names, dates and assignees are edited in the `Tasks` sheet; the sidebar creates tasks, updates progress and status, and edits dependencies.
- Milestones are added and edited in the `Milestones` sheet.
- The Gantt chart and the Critical Path Report are snapshots: run them again after changes.
- Dependencies are finish-to-start. The critical path is computed from each task's length and its dependencies, counted from day 0 as if every task started as soon as what it waits on finishes; the planned dates are compared with it and conflicts are reported, not rescheduled.
- The `Project Dashboard` sheet's formulas refer to the default column positions of the Tasks sheet; an existing `Project Dashboard` from an older version keeps its old formulas (delete it and run Setup Project to recreate it).
- Team members are matched to tasks by name, regardless of case.
- Setup never resets a project. To start over, delete the ProjectFlow sheets and run Setup Project again.

## Manual checklist in Google Sheets

1. Install a test deployment, open a new spreadsheet: **Extensions > ProjectFlow** shows all seven items before authorizing, and the authorization prompt lists only the two scopes in `appsscript.json`.
2. **Setup Project**: four sheets appear with "Example" rows dated around today; the Duration column shows numbers; Status and Priority drop-downs also work on row 900.
3. **Setup Project** again: "already set up; nothing was changed", no question is asked and your edits remain (the WAVES.md "run setup a second time" check: data must survive).
4. In another spreadsheet, create a sheet named "Tasks" with other data (for example ResourceFlow's) and run Setup Project: it stops with a message and the sheet is untouched.
5. Set the time zone to America/New_York (File > Settings) and create a task from 2026-03-05 to 2026-03-09 in the sidebar: the sheet shows those dates and Duration 5; the Plan tab gives it 5 days.
6. Create a task named `=1+1`: the cell shows `=1+1` as text (the LIVE_TEST_FINDINGS.md injection check).
7. Delete the last task row and create another task: it gets a new ID, never the deleted one (the WAVES.md ID check).
8. Move a task's slider to 100%: Completed. Set a task to On Hold and move the slider: it stays On Hold. Choose In Progress: the progress is unchanged.
9. Check the Dashboard totals and milestones against the sheets. Add a team member with capacity 2 and assign a task: Team shows "1 open" and "Workload 50%".
10. Plan tab: the critical path and slack are listed. In Edit Dependencies, try to make a loop: it is refused. Type a loop into the Dependencies column, click Refresh: the Plan tab names the loop and the editor lists the tasks; untick one to fix it.
11. **Create Gantt Chart** from the menu: "Gantt chart drawn for N tasks on the "Gantt Chart" sheet. K on the critical path, in red." (the LIVE_TEST_FINDINGS.md message). Check in Google Sheets, since this split is new: bars start on the right day, critical tasks are red, the others green, the offset series is invisible, and zeros in the two duration columns show as blank.
12. **Critical Path Report**: the sheet lists slack per task; running it again rebuilds it without asking; a hand-made "Critical Path" sheet is asked about first.
13. **Update Progress** opens the sidebar on the Tasks tab; **Help** shows separate lines.
