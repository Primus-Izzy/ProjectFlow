# Changelog

## 1.1.0 - 2026-12-01

This version is built on the owner's August 2026 remediation of ProjectFlow (dependencies, the
critical path, a Plan tab with a dependency editor, workload by assignee, a stacked bar Gantt chart,
a Critical Path Report, a formula-injection guard and task IDs that are never reused) with the fixes
and features of the January 2026 review merged in. Compared with 1.0.0:

### Added

- **Dependencies**: each task lists the task IDs it waits on. Unknown IDs are refused when a task is
  created, and the Plan tab's **Edit Dependencies** form refuses self-references and loops (with the
  tasks on the loop named).
- **Critical path**: the Plan tab shows the project length, the tasks with zero slack and the slack of
  the others; **Critical Path Report** (menu or Plan tab) writes earliest and latest start and
  finish, slack and the critical flag of every task to a `Critical Path` sheet.
- **Dependency problems** in the Plan tab (loops, self-references, unknown IDs, tasks planned to start
  before what they wait on finishes) and warnings on each task in the Tasks tab.
- **Workload**: per assignee in the Plan tab (open, done, overdue, cancelled, open days), and per team
  member against a capacity in the Team tab, both counted live from the tasks.
- **Add Team Member** form, and a `Capacity (tasks)` column for new Team sheets.
- **Milestones** on the Dashboard tab with days left and overdue flags; tasks due in the next 7 days.
- Task filters (open, overdue, completed, all; by person) and the Cancelled status in the sidebar.
- `appsscript.json` with the narrowest scopes, unit tests, browser tests, README, TESTING.md and
  Marketplace listing data.

### Fixed

- "Create Gantt Chart" only copied six columns into a table. It now draws a real stacked bar chart
  (fixed in the August build), counts days on the calendar so a daylight-saving change no longer
  shifts bars or shortens tasks, draws the critical path in red, and reports its result from the
  menu.
- Setup Project erased existing `Tasks`, `Team`, `Milestones` and `Project Dashboard` sheets (the
  August build asked first, but Yes still erased them, the dashboard without saying so). Setup now
  only creates missing sheets and never overwrites data, including another add-on's `Tasks` sheet.
- The Tasks tab never loaded once tasks had dates: they were sent to the sidebar as `Date` objects.
- Dates picked in the sidebar were saved a day early west of UTC.
- Tasks could end before they started (shown with a positive duration), have no name or dates, or
  carry any status, priority or progress; updating a task that does not exist reported success.
- Choosing a status reset the progress (In Progress set 50%, On Hold 0%).
- Overdue counts included tasks due today and cancelled tasks, the average progress included
  cancelled tasks, and the summary read fixed column positions. Cancelled tasks also lengthened the
  plan, could be on the critical path and held up the tasks waiting on them.
- With a dependency loop, the dependency editor offered no task to fix it, and the loop message also
  named tasks that only waited on the loop.
- Team "Active Tasks" were static sample numbers; workload is now calculated from the tasks.
- Task IDs could collide (fixed in the August build: IDs are never reused, even after deleting
  rows); the ID counter now also runs under a document lock.
- Sample progress showed 10000% (fixed in the August build); progress stored by version 1.0 as whole
  percentages is still read correctly.
- Help showed literal `\n` characters; "Update Progress" only showed a message; `createAddonMenu()`
  was called with an argument; formats and drop-down lists covered only 100 rows; the dashboard sheet
  counted cancelled tasks.
- Sidebar: tabs relied on the global `event`, a number typed as status or priority broke the task
  list, data was inserted without escaping (fixed in the August build), dates could show a day off,
  an assignee was required, errors went to the console or to blocking `alert()` boxes, and results
  disappeared after a few seconds.
- Typed text that looks like a formula, a number or a date (`=1+1`, `007`) is stored as text.

### Changed

- **Update Progress** opens the sidebar on the Tasks tab.
- Example rows created by setup are marked "Example", dated around today, use `@example.com`
  addresses, and their dependencies point at the example tasks.
- Duration (Days) is a formula for every task, so it follows date edits in the sheet.
- The Gantt chart table has Not critical / Critical path, Duration, Progress and Status columns;
  cancelled tasks are left out of the chart, the plan and the report.
- The sidebar is laid out for the 300-pixel Sheets sidebar with five tabs (Dashboard, Tasks, Plan,
  Create, Team), uses system fonts and shows results in the panel.
- The manifest's time zone is `Etc/UTC`; dates use the spreadsheet's time zone.

### Removed

- Setup's erase-and-reseed path and its confirmation: setup must not lose data when it runs twice. To
  start over, delete the ProjectFlow sheets and run Setup Project.
- The static `Active Tasks` and `Workload %` columns from new Team sheets (live values in the sidebar
  instead; existing sheets keep their columns), the unused `include()` and `calculateDuration`
  helpers, and the 400-pixel sidebar width (Sheets ignores it).

## 1.0.0

- Original release: setup of task, team, milestone and dashboard sheets, a sidebar with dashboard,
  task list, task creation and team overview, and a task table in a "Gantt Chart" sheet.
