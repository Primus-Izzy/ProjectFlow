// Unit tests for ProjectFlow's core behaviour, run against the gas-mock Apps Script runtime.
// The mock's spreadsheet time zone is America/New_York unless a test says otherwise; daylight
// saving time starts there on 2026-03-08.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createAddonRuntime } from '../tools/gas-mock/index.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const TZ = 'America/New_York';
const TASK_HEADERS = ['Task ID', 'Task Name', 'Description', 'Assignee', 'Start Date', 'End Date', 'Duration (Days)', 'Status', 'Priority', 'Progress %', 'Dependencies', 'Created Date'];

const todayKey = (timeZone = TZ) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const shift = (key, days) => new Date(Date.parse(`${key}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const keyOf = (date, timeZone = TZ) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const plain = value => JSON.parse(JSON.stringify(value));

/** Midnight of a yyyy-MM-dd day in New York, as Sheets stores a date cell there. */
function nyMidnight(key) {
  const [y, m, d] = key.split('-').map(Number);
  let guess = Date.UTC(y, m - 1, d, 5);
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(new Date(guess)).map(p => [p.type, Number(p.value)]));
    guess += Date.UTC(y, m - 1, d) - Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  }
  return new Date(guess);
}

function emptyRuntime(options = {}) {
  return createAddonRuntime(SRC, { spreadsheet: { name: 'Project', sheets: { Sheet1: [['Notes']] } }, ...options });
}

/** A spreadsheet with only a header-row Tasks sheet plus the given rows. */
function withTasks(rows = [], options = {}) {
  return createAddonRuntime(SRC, { spreadsheet: { name: 'Project', sheets: { Tasks: [TASK_HEADERS, ...rows] } }, ...options });
}

/** A task row; dates given as yyyy-MM-dd are stored as text unless dateCells is set. */
function task(id, name, start, end, status = 'Not Started', extra = {}, dateCells = false) {
  const date = key => (key && dateCells ? nyMidnight(key) : key);
  const row = { 'Task ID': id, 'Task Name': name, 'Start Date': date(start), 'End Date': date(end), Status: status, Priority: 'Medium', 'Progress %': 0, ...extra };
  return TASK_HEADERS.map(h => row[h] ?? '');
}

/**
 * The network from the owner's logic check, with real date cells:
 *   A(3) -> B(5) -> D(2) is the longest path (10 days), A -> C(1) -> D has 4 days of slack.
 * B runs over the daylight-saving change, D starts on the day B ends, E waits on a missing task
 * and X is cancelled (long, and D waits on it).
 */
function network() {
  return [
    task('TSK001', 'A', '2026-03-02', '2026-03-04', 'Completed', { Assignee: 'Ann', 'Progress %': 1 }, true),
    task('TSK002', 'B', '2026-03-05', '2026-03-09', 'In Progress', { Assignee: 'ann', Dependencies: 'TSK001' }, true),
    task('TSK003', 'C', '2026-03-05', '2026-03-05', 'Not Started', { Assignee: 'Bo', Dependencies: 'TSK001' }, true),
    task('TSK004', 'D', '2026-03-09', '2026-03-10', 'Not Started', { Dependencies: 'TSK002, TSK003, TSK009' }, true),
    task('TSK009', 'X (cancelled)', '2026-03-02', '2026-03-20', 'Cancelled', { Assignee: 'Bo' }, true),
  ];
}

test('setup creates the project sheets with labelled example rows, and running it again changes nothing', () => {
  const rt = emptyRuntime();
  const result = rt.callFromClient('setupProjectWorkspace');
  assert.equal(result.success, true);
  assert.deepEqual(result.created, ['Tasks', 'Team', 'Milestones', 'Project Dashboard']);
  assert.deepEqual(rt.sheetNames(), ['Sheet1', 'Tasks', 'Team', 'Milestones', 'Project Dashboard']);
  const tasks = rt.values('Tasks');
  assert.deepEqual(tasks[0], TASK_HEADERS);
  assert.deepEqual(tasks.slice(1).map(row => row[0]), ['TSK001', 'TSK002', 'TSK003']);
  assert.ok(tasks.slice(1).every(row => String(row[1]).startsWith('Example: ')), 'example rows are labelled');
  assert.deepEqual(tasks.slice(1).map(row => row[10]), ['', 'TSK001', 'TSK002'], 'example dependencies point at example tasks');
  assert.equal(keyOf(tasks[2][4]), shift(todayKey(), -5), 'example dates are relative to today');
  assert.deepEqual(tasks.slice(1).map(row => row[9]), [1, 0.5, 0], 'progress is stored as a fraction');
  assert.equal(rt.formulas('Tasks').length, 3, 'Duration (Days) is a formula');
  assert.deepEqual(rt.values('Team')[0], ['Member ID', 'Name', 'Role', 'Email', 'Department', 'Capacity (tasks)']);
  assert.deepEqual(rt.values('Team').slice(1).map(row => row[0]), ['TM001', 'TM002']);
  assert.ok(rt.values('Team').slice(1).every(row => /@example\.com$/.test(row[3])));
  assert.deepEqual(rt.values('Milestones').slice(1).map(row => row[5]), ['TSK002', 'TSK003'], 'milestones depend on tasks that exist');
  assert.equal(rt.values('Project Dashboard')[0][0], 'Project Summary');
  const sheet = rt.sheet('Tasks');
  assert.ok(sheet.getRange(sheet.getMaxRows(), 8).getDataValidation(), 'the Status drop-down covers the whole column, not 100 rows');

  const dashboard = Object.fromEntries(rt.formulas('Project Dashboard').map(f => [rt.values('Project Dashboard')[f.row - 1][0], f.formula]));
  assert.match(dashboard['Overdue Tasks:'], /Tasks!H2:H<>"Cancelled"/, 'cancelled tasks are not overdue');
  assert.equal(dashboard['Project Progress:'], '=IFERROR(AVERAGEIF(Tasks!H2:H,"<>Cancelled",Tasks!J2:J),0)');
  assert.equal(dashboard['Cancelled:'], '=COUNTIF(Tasks!H2:H,"Cancelled")');

  rt.edit('Tasks!B2', 'My real task');
  const before = JSON.stringify(rt.values('Tasks'));
  const alerts = rt.state.alerts.length;
  const again = rt.callFromClient('setupProjectWorkspace');
  assert.deepEqual(again.created, []);
  assert.match(again.message, /already set up/);
  assert.equal(JSON.stringify(rt.values('Tasks')), before, 'existing tasks are kept');
  assert.equal(rt.state.alerts.length, alerts, 'nothing to confirm: setup never erases');

  rt.sheet('Tasks').deleteRows(2, 3);
  assert.equal(rt.callFromClient('createTask', { taskName: 'First real task', startDate: '2026-03-02', endDate: '2026-03-03' }).taskId, 'TSK004',
    'IDs given to the example rows are never issued again');
});

test("setup never overwrites a user's own sheet or dashboard, and keeps older project sheets", () => {
  const own = [['Resource', 'Hours'], ['Ann', 8]];
  const rt = createAddonRuntime(SRC, { spreadsheet: { name: 'P', sheets: { Tasks: own } }, uiResponses: { alert: 'YES' } });
  rt.call('setupProject');
  assert.match(rt.state.alerts.at(-1).prompt, /already has "Tasks" with other data/);
  assert.deepEqual(rt.values('Tasks'), own, 'even answering Yes to everything erases nothing');
  assert.deepEqual(rt.sheetNames(), ['Tasks'], 'nothing is created when a sheet name is taken');

  const legacyTeam = [['Member ID', 'Name', 'Role', 'Email', 'Department', 'Active Tasks', 'Workload %'], ['TM001', 'Ann', 'PM', 'ann@example.com', 'PMO', 9, 0.4]];
  const notes = [['My own notes']];
  const rt2 = createAddonRuntime(SRC, { spreadsheet: { name: 'P', sheets: { Team: legacyTeam, 'Project Dashboard': notes } } });
  const result = rt2.callFromClient('setupProjectWorkspace');
  assert.equal(result.success, true);
  assert.deepEqual(result.created, ['Tasks', 'Milestones']);
  assert.deepEqual(rt2.values('Team')[1].slice(0, 5), ['TM001', 'Ann', 'PM', 'ann@example.com', 'PMO']);
  assert.equal(rt2.values('Team')[0][7], 'Capacity (tasks)', 'missing headers are added at the end');
  assert.deepEqual(rt2.values('Project Dashboard'), notes, 'an existing Project Dashboard sheet is left alone');

  const rt3 = emptyRuntime({ uiResponses: { alert: 'YES' } });
  rt3.call('setupProject');
  rt3.edit('Tasks!B2', 'My real task');
  rt3.call('setupProject');
  assert.equal(rt3.values('Tasks')[1][1], 'My real task', 'running Setup Project twice from the menu keeps the data');
  assert.match(rt3.state.alerts.at(-1).prompt, /already set up; nothing was changed/);
});

test('createTask validates input, stores dates in the spreadsheet time zone and never reuses IDs', () => {
  const rt = withTasks([task('TSK001', 'Plan', '2026-03-02', '2026-03-06'), task('TSK517', 'From 1.0.0', '2026-03-02', '2026-03-03')]);
  const bad = data => rt.callFromClient('createTask', { taskName: 'X', startDate: '2026-03-10', endDate: '2026-03-12', ...data }).error;
  assert.equal(bad({ taskName: ' ' }), 'Please enter a task name.');
  assert.equal(bad({ startDate: '' }), 'Please choose a start date.');
  assert.equal(bad({ endDate: '2026-03-01' }), 'The end date is before the start date.');
  assert.match(bad({ startDate: '2026-02-30' }), /not a valid calendar date/);
  assert.match(bad({ dependencies: 'TSK001, TSK999' }), /^Unknown dependency task ID: TSK999\./);
  assert.match(bad({ priority: 'Urgent' }), /not a valid priority/);
  assert.match(bad({ status: 'Blocked' }), /not a valid status/);
  assert.match(bad({ progress: 700 }), /from 0 to 100/);
  assert.equal(rt.values('Tasks').length, 3, 'nothing was written for invalid input');

  const created = rt.callFromClient('createTask', { taskName: '=HYPERLINK("x")', startDate: '2026-03-09', endDate: '2026-03-13', dependencies: 'tsk001 TSK001', assignee: '007' });
  assert.deepEqual(created, { success: true, taskId: 'TSK518', message: 'Task TSK518 "=HYPERLINK("x")" created.' });
  const row = rt.values('Tasks').at(-1);
  assert.equal(row[1], '=HYPERLINK("x")', 'text is stored as text, not as a formula');
  assert.equal(row[3], '007', 'text such as 007 is not turned into a number');
  assert.equal(keyOf(row[4]), '2026-03-09', 'not a day early (the 1.0 code parsed the date as UTC)');
  assert.equal(keyOf(row[5]), '2026-03-13');
  assert.deepEqual([row[7], row[8], row[9], row[10]], ['Not Started', 'Medium', 0, 'TSK001']);
  assert.deepEqual(rt.formulas('Tasks').map(f => f.formula), ['=IF(AND(ISNUMBER(E4),ISNUMBER(F4)),DAYS(F4,E4)+1,"")']);

  const ids = Array.from({ length: 25 }, (_, i) => rt.callFromClient('createTask', { taskName: `T${i}`, startDate: '2026-03-09', endDate: '2026-03-09' }).taskId);
  assert.equal(new Set(ids).size, 25);
  assert.deepEqual([ids[0], ids[24]], ['TSK519', 'TSK543']);
  rt.sheet('Tasks').deleteRows(rt.sheet('Tasks').getLastRow(), 1);
  assert.equal(rt.callFromClient('createTask', { taskName: 'After a deletion', startDate: '2026-03-09', endDate: '2026-03-09' }).taskId, 'TSK544',
    'the ID of a deleted row is not issued again');
});

test('getTasks sends plain data with overdue status, normalized progress and dependency warnings', () => {
  const today = todayKey();
  const rt = withTasks([
    task('TSK001', 'Due today', shift(today, -3), today, 'In Progress', { 'Progress %': 75 }, true),
    task('TSK002', 'Late', shift(today, -9), shift(today, -1), 'In Progress', { 'Progress %': 0.25 }, true),
    task('TSK003', 'Done late', shift(today, -9), shift(today, -2), 'Completed', { 'Progress %': 1 }),
    task('TSK004', 'Cancelled late', shift(today, -9), shift(today, -2), 'cancelled'),
    task('TSK005', 'Too early', shift(today, -1), shift(today, 5), 'Not Started', { Dependencies: 'TSK001, TSK404' }),
    task('TSK006', 'After a cancelled task', shift(today, -3), shift(today, 2), 'Not Started', { Dependencies: 'TSK004', Priority: 7 }),
    task('', 'Row without ID is ignored', today, today),
  ]);
  const result = rt.callFromClient('getTasks');
  assert.ok(result && result.success, 'getTasks must not send Date objects to the sidebar');
  assert.deepEqual(rt.state.clientProblems, []);
  const byId = Object.fromEntries(result.tasks.map(t => [t.id, t]));
  assert.deepEqual(Object.keys(byId), ['TSK001', 'TSK002', 'TSK003', 'TSK004', 'TSK005', 'TSK006']);
  assert.equal(byId.TSK001.overdue, false, 'a task due today is not overdue yet');
  assert.equal(byId.TSK001.progress, 75, '1.0.0 stored whole percentages');
  assert.equal(byId.TSK001.duration, 4);
  assert.equal(byId.TSK001.startDate, shift(today, -3));
  assert.equal(byId.TSK002.overdue, true);
  assert.equal(byId.TSK002.progress, 25);
  assert.equal(byId.TSK003.overdue, false);
  assert.equal(byId.TSK004.status, 'Cancelled');
  assert.equal(byId.TSK004.overdue, false);
  assert.deepEqual(byId.TSK005.waitingFor, ['TSK001']);
  assert.equal(byId.TSK005.conflicts.length, 2);
  assert.match(byId.TSK005.conflicts.join(' '), /before TSK001 ends[\s\S]*TSK404, which is not in the Tasks sheet/);
  assert.deepEqual([byId.TSK006.waitingFor, byId.TSK006.conflicts], [[], []], 'a cancelled task holds nothing up');
  assert.equal(byId.TSK006.priority, 'Medium', 'a number typed as priority does not break the list');
});

test('updating progress and status follows clear rules and keeps manual statuses', () => {
  const rt = withTasks([task('TSK001', 'A', '2026-03-02', '2026-03-06'), task('TSK002', 'B', '2026-03-02', '2026-03-06', 'On Hold', { 'Progress %': 0.4 })]);
  const update = (...args) => rt.callFromClient('updateTaskProgress', ...args);
  const cells = id => {
    const row = rt.values('Tasks').find(r => r[0] === id);
    return [row[7], row[9]];
  };
  assert.equal(update('TSK001', 30, '').status, 'In Progress');
  assert.deepEqual(cells('TSK001'), ['In Progress', 0.3]);
  assert.equal(update('tsk001', 100, '').status, 'Completed', 'IDs match regardless of case');
  assert.equal(update('TSK001', 60, '').status, 'In Progress', 'reopening a completed task');
  assert.deepEqual(update('TSK001', null, 'Not Started').progress, 0);
  assert.deepEqual(update('TSK001', null, 'Completed').progress, 100);
  assert.deepEqual(cells('TSK001'), ['Completed', 1]);

  assert.equal(update('TSK002', 70, '').status, 'On Hold', 'progress changes keep On Hold');
  assert.deepEqual(update('TSK002', null, 'In Progress'), { success: true, progress: 70, status: 'In Progress', message: 'TSK002 is in progress (70%).' },
    'choosing In Progress keeps the progress (the 1.0 sidebar set it to 50%)');
  assert.match(update('TSK404', 50, '').error, /Task not found/);
  assert.match(update('TSK001', 150, '').error, /from 0 to 100/);
  assert.match(update('TSK001', null, 'Blocked').error, /not a valid status/);
  assert.deepEqual(cells('TSK001'), ['Completed', 1], 'invalid updates change nothing');
});

test('the dashboard summary finds columns by header, excludes cancelled tasks and lists milestones', () => {
  const today = todayKey();
  const rt = withTasks([
    task('TSK001', 'Done', shift(today, -9), shift(today, -2), 'Completed', { 'Progress %': 1 }),
    task('TSK002', 'Late', shift(today, -9), shift(today, -1), 'In Progress', { 'Progress %': 0.5 }, true),
    task('TSK003', 'Soon', today, shift(today, 3), 'Not Started'),
    task('TSK004', 'Dropped', shift(today, -9), shift(today, -2), 'Cancelled'),
    task('TSK005', 'Due today', shift(today, -2), today, 'In Progress', { 'Progress %': 0.3 }, true),
  ]);
  rt.setValues('Milestones', [
    ['Milestone ID', 'Milestone Name', 'Description', 'Target Date', 'Status', 'Dependencies', 'Notes'],
    ['MS002', 'Launch', '', shift(today, 10), 'Not Started', '', ''],
    ['MS001', 'Kickoff', '', shift(today, -1), 'In Progress', '', ''],
  ]);
  const result = rt.callFromClient('getProjectSummary');
  assert.equal(result.success, true);
  assert.deepEqual(result.summary, {
    totalTasks: 5, completedTasks: 1, inProgressTasks: 2, notStartedTasks: 1, onHoldTasks: 0, cancelledTasks: 1,
    overdueTasks: 1, dueThisWeek: 2, averageProgress: 45,
  });
  assert.deepEqual(result.milestones.map(m => [m.name, m.overdue, m.daysLeft]), [['Kickoff', true, -1], ['Launch', false, 10]]);

  const moved = createAddonRuntime(SRC, { spreadsheet: { name: 'P', sheets: { Tasks: [
    ['Task ID', 'Task Name', 'Status', 'Progress %', 'End Date'],
    ['TSK001', 'Reordered', 'Completed', 1, shift(today, -2)],
  ] } } });
  assert.deepEqual(plain(moved.callFromClient('getProjectSummary').summary).completedTasks, 1, 'columns are found by their header');

  const fresh = emptyRuntime();
  assert.equal(fresh.callFromClient('getProjectSummary').needsSetup, true);
  assert.equal(withTasks([]).callFromClient('getProjectSummary').summary.totalTasks, 0);
});

test('team workload is computed live from the tasks, and members can be added', () => {
  const today = todayKey();
  const rt = withTasks([
    task('TSK001', 'A', shift(today, -5), shift(today, -1), 'In Progress', { Assignee: 'ann' }),
    task('TSK002', 'B', today, shift(today, 2), 'Not Started', { Assignee: 'Ann' }),
    task('TSK003', 'C', today, shift(today, 2), 'Completed', { Assignee: 'Ann' }),
    task('TSK004', 'D', shift(today, -5), shift(today, -1), 'Cancelled', { Assignee: 'Ann' }),
  ]);
  assert.equal(rt.callFromClient('getTeamMembers').needsSetup, true);
  assert.match(rt.callFromClient('addTeamMember', { name: '' }).error, /enter a name/);
  assert.match(rt.callFromClient('addTeamMember', { name: 'Ann', email: 'ann@' }).error, /not a valid email/);
  assert.match(rt.callFromClient('addTeamMember', { name: 'Ann', capacity: '2.5' }).error, /whole number/);
  assert.deepEqual(rt.callFromClient('addTeamMember', { name: 'Ann', capacity: '4', role: 'Designer' }), { success: true, memberId: 'TM001', message: 'Added Ann to the team.' });
  assert.match(rt.callFromClient('addTeamMember', { name: 'ANN' }).error, /already on the team/);
  assert.equal(rt.callFromClient('addTeamMember', { name: 'Bo' }).memberId, 'TM002');
  rt.sheet('Team').deleteRows(3, 1);
  assert.equal(rt.callFromClient('addTeamMember', { name: 'Cy', role: '=1+1' }).memberId, 'TM003', 'member IDs are not reused either');
  assert.equal(rt.values('Team').at(-1)[2], '=1+1');
  assert.equal(rt.formulas('Team').length, 0);

  const members = rt.callFromClient('getTeamMembers').members;
  const ann = members.find(m => m.name === 'Ann');
  assert.deepEqual([ann.activeTasks, ann.inProgressTasks, ann.overdueTasks, ann.workload], [2, 1, 1, 50]);
  const cy = members.find(m => m.name === 'Cy');
  assert.deepEqual([cy.activeTasks, cy.workload], [0, null]);
});

test('the critical path follows the dependencies, counts calendar days and leaves cancelled tasks out', () => {
  const rt = withTasks(network());
  const plan = rt.callFromClient('getProjectPlan');
  assert.equal(plan.success, true, plan.error);
  assert.deepEqual(rt.state.clientProblems, []);
  const byId = Object.fromEntries(plan.nodes.map(n => [n.id, n]));
  assert.deepEqual(Object.keys(byId).sort(), ['TSK001', 'TSK002', 'TSK003', 'TSK004'], 'the cancelled task is not planned');
  assert.equal(byId.TSK002.duration, 5, 'B runs Mar 5-9: five days, although Mar 8 is 23 hours long in New York');
  assert.equal(plan.projectDuration, 10);
  assert.deepEqual(plan.criticalPath.map(n => n.id), ['TSK001', 'TSK002', 'TSK004']);
  assert.deepEqual([byId.TSK003.slack, byId.TSK003.critical], [4, false]);
  assert.deepEqual([byId.TSK004.earliestStart, byId.TSK004.earliestFinish], [8, 10], 'waiting on the cancelled task does not delay D');
  assert.deepEqual(byId.TSK004.dependsOn.sort(), ['TSK002', 'TSK003']);
  assert.deepEqual([plan.taskCount, plan.cancelledCount], [4, 1]);
  assert.deepEqual(plan.scheduleViolations, [{ taskId: 'TSK004', taskName: 'D', dependsOn: 'TSK002', predecessorEnd: '2026-03-09', plannedStart: '2026-03-09' }]);
  assert.deepEqual(plan.missingDependencies, []);

  rt.setValues('Tasks', [TASK_HEADERS, ...network(), task('TSK010', 'E', '2026-03-11', '2026-03-12', 'Not Started', { Dependencies: 'TSK404 tsk010' })]);
  const withProblems = rt.callFromClient('getProjectPlan');
  assert.deepEqual(withProblems.missingDependencies, [{ taskId: 'TSK010', taskName: 'E', missingId: 'TSK404' }]);
  assert.deepEqual(withProblems.selfReferences, ['TSK010']);
});

test('workload by assignee counts open, overdue and cancelled work, and the editor survives a loop', () => {
  const today = todayKey();
  const rt = withTasks([
    task('TSK001', 'Due today', shift(today, -3), today, 'In Progress', { Assignee: 'Ann' }, true),
    task('TSK002', 'Late', shift(today, -5), shift(today, -1), 'Not Started', { Assignee: 'ann' }, true),
    task('TSK003', 'Dropped', shift(today, -9), shift(today, -2), 'Cancelled', { Assignee: 'Ann' }, true),
    task('TSK004', 'Done', shift(today, -9), shift(today, -2), 'Completed', { Assignee: 'Bo' }, true),
    task('TSK005', 'Nobody', today, shift(today, 1)),
  ]);
  const workload = rt.callFromClient('getProjectPlan').workload;
  assert.deepEqual(workload, [
    { assignee: 'Ann', totalTasks: 3, openTasks: 2, completedTasks: 0, cancelledTasks: 1, overdueTasks: 1, openDays: 9 },
    { assignee: 'Unassigned', totalTasks: 1, openTasks: 1, completedTasks: 0, cancelledTasks: 0, overdueTasks: 0, openDays: 2 },
    { assignee: 'Bo', totalTasks: 1, openTasks: 0, completedTasks: 1, cancelledTasks: 0, overdueTasks: 0, openDays: 0 },
  ], 'a task due today is not overdue, a cancelled one is not open, and names match regardless of case');

  rt.edit('Tasks!K2', 'TSK002');
  rt.edit('Tasks!K3', 'TSK001');
  const loop = rt.callFromClient('getProjectPlan');
  assert.deepEqual([loop.hasCycle, loop.cycleMembers, loop.nodes], [true, ['TSK001', 'TSK002'], []]);
  assert.deepEqual(loop.tasks.map(t => [t.id, t.dependencies]), [['TSK001', ['TSK002']], ['TSK002', ['TSK001']], ['TSK003', []], ['TSK004', []], ['TSK005', []]],
    'the dependency editor still lists every task, so the loop can be fixed from the sidebar');
});

test('setTaskDependencies refuses unknown IDs, self-references and loops, and saves the rest', () => {
  const rt = withTasks([
    task('TSK001', 'A', '2026-03-02', '2026-03-04'),
    task('TSK002', 'B', '2026-03-05', '2026-03-09', 'Not Started', { Dependencies: 'TSK001' }),
    task('tsk003', 'C (typed in lower case)', '2026-03-10', '2026-03-11', 'Cancelled', { Dependencies: 'TSK002' }),
  ]);
  const set = (...args) => rt.callFromClient('setTaskDependencies', ...args);
  assert.equal(set('TSK404', []).error, 'Task TSK404 was not found.');
  assert.equal(set('TSK002', ['TSK404']).error, 'Unknown task ID: TSK404');
  assert.equal(set('TSK001', ['TSK001']).error, 'A task cannot depend on itself.');
  assert.equal(set('TSK001', ['TSK002']).error, 'That would create a circular dependency involving: TSK001, TSK002');
  assert.match(set('TSK001', 'TSK003').error, /circular dependency/, 'a loop through a cancelled task is refused too');
  assert.equal(rt.values('Tasks')[1][10], '', 'refused edits write nothing');

  assert.deepEqual(set('TSK003', ['tsk001', 'TSK002', 'TSK001']), { success: true, message: 'Task tsk003 now waits on TSK001, TSK002.' });
  assert.equal(rt.values('Tasks')[3][10], 'TSK001, TSK002');
  assert.deepEqual(set('TSK002', []), { success: true, message: 'Task TSK002 no longer waits on anything.' });
  assert.equal(rt.values('Tasks')[2][10], '');
});

test('the Gantt chart is a stacked bar chart in calendar days, with the critical path in red', () => {
  const rt = withTasks([...network(), task('TSK011', 'No dates', '', '')]);
  const result = rt.callFromClient('generateGanttChart');
  assert.equal(result.success, true, result.error);
  assert.equal(result.message, 'Gantt chart drawn for 4 tasks on the "Gantt Chart" sheet. 3 on the critical path, in red; 1 task without valid start and end dates left out; 1 cancelled task not drawn.');
  assert.equal(rt.eval('SpreadsheetApp.getActiveSheet().getName()'), 'Gantt Chart', 'the chart is shown');

  const values = rt.values('Gantt Chart');
  assert.equal(values[0][0], 'ProjectFlow Gantt');
  assert.deepEqual(values[1], ['Task', 'Offset (days)', 'Not critical (days)', 'Critical path (days)', 'Start Date', 'End Date', 'Duration (days)', 'Assignee', 'Status', 'Progress', 'On Critical Path']);
  assert.deepEqual(values.slice(2).map(row => [row[0], row[1], row[2], row[3], row[6], row[10]]), [
    ['A', 0, 0, 3, 3, 'Yes'],
    ['B', 3, 0, 5, 5, 'Yes'],
    ['C', 3, 1, 0, 1, 'No'],
    ['D', 7, 0, 2, 2, 'Yes'],
  ], 'offsets and lengths count calendar days across the daylight-saving change');
  assert.deepEqual(values.slice(2).map(row => keyOf(row[4])), ['2026-03-02', '2026-03-05', '2026-03-05', '2026-03-09']);

  const charts = rt.sheet('Gantt Chart').getCharts();
  assert.equal(charts.length, 1);
  assert.equal(charts[0].getRanges()[0].getA1Notation(), 'A2:D6', 'the chart plots task, offset and the two duration series');
  assert.deepEqual(plain(charts[0].getOptions().get('series')), { 0: { color: '#ffffff' }, 1: { color: '#34a853' }, 2: { color: '#d93025' } });
  assert.equal(charts[0].getOptions().get('isStacked'), true);
  assert.equal(rt.state.charts.at(-1).type, 'BAR');

  assert.equal(rt.callFromClient('generateGanttChart').success, true);
  assert.equal(rt.sheet('Gantt Chart').getCharts().length, 1, 'regenerating replaces the chart');

  const own = createAddonRuntime(SRC, { spreadsheet: { name: 'P', sheets: { Tasks: [TASK_HEADERS, task('TSK001', 'A', '2026-01-01', '2026-01-02')], 'Gantt Chart': [['My own chart']] } }, uiResponses: { alert: 'NO' } });
  const declined = own.callFromClient('generateGanttChart');
  assert.deepEqual([declined.success, declined.cancelled], [false, true]);
  assert.match(own.state.alerts.at(-1).prompt, /holds 1 row that ProjectFlow did not create/);
  assert.deepEqual(own.values('Gantt Chart'), [['My own chart']], 'declining keeps the sheet');
});

test('the critical path report lists every planned task with its slack', () => {
  const rt = withTasks(network());
  const result = rt.callFromClient('createCriticalPathReport');
  assert.equal(result.success, true, result.error);
  assert.equal(result.message, 'Critical path written to "Critical Path": 3 of 4 tasks have zero slack, project length 10 days. ' +
    'Note: 1 task(s) are planned to start before a task they wait on finishes; 1 cancelled task(s) are left out.');
  const values = rt.values('Critical Path');
  assert.equal(values[0][0], 'ProjectFlow Critical Path');
  assert.deepEqual(values.slice(2).map(row => [row[0], row[3], row[4], row[5], row[8], row[9]]), [
    ['TSK001', 3, 0, 3, 0, 'Yes'],
    ['TSK002', 5, 3, 8, 0, 'Yes'],
    ['TSK003', 1, 3, 4, 4, 'No'],
    ['TSK004', 2, 8, 10, 0, 'Yes'],
  ]);
  assert.equal(rt.eval('SpreadsheetApp.getActiveSheet().getName()'), 'Critical Path');

  rt.edit('Tasks!K2', 'TSK004');
  assert.match(rt.callFromClient('createCriticalPathReport').error, /depend on each other in a circle, so no schedule exists: TSK001, TSK002, TSK003, TSK004$/);
  rt.edit('Tasks!K2', 'TSK002');
  rt.edit('Tasks!K4', '');
  assert.match(rt.callFromClient('createCriticalPathReport').error, /exists: TSK001, TSK002$/, 'a task that only waits on a loop (D) is not named as part of it');

  const handMade = [['My notes about the critical path'], ['keep me']];
  const sheets = { Tasks: [TASK_HEADERS, task('TSK001', 'A', '2026-01-01', '2026-01-02')], 'Critical Path': handMade };
  const no = createAddonRuntime(SRC, { spreadsheet: { name: 'P', sheets }, uiResponses: { alert: 'NO' } });
  assert.equal(no.callFromClient('createCriticalPathReport').cancelled, true);
  assert.deepEqual(no.values('Critical Path'), handMade, 'a sheet ProjectFlow did not write is kept when the answer is No');
  const yes = createAddonRuntime(SRC, { spreadsheet: { name: 'P', sheets }, uiResponses: { alert: 'YES' } });
  assert.equal(yes.callFromClient('createCriticalPathReport').success, true);
  assert.equal(yes.values('Critical Path')[0][0], 'ProjectFlow Critical Path');
  const alerts = yes.state.alerts.length;
  assert.equal(yes.callFromClient('createCriticalPathReport').success, true);
  assert.equal(yes.state.alerts.length, alerts, 'its own report is rebuilt without asking');
});

test('empty and header-only sheets give friendly messages instead of errors', () => {
  const rt = withTasks([]);
  assert.deepEqual(rt.callFromClient('getTasks').tasks, []);
  assert.match(rt.callFromClient('generateGanttChart').error, /No task has both a start and an end date/);
  assert.match(rt.callFromClient('createCriticalPathReport').error, /no tasks to analyse yet/);
  assert.deepEqual(plain(rt.callFromClient('getProjectPlan')).nodes, []);
  const none = emptyRuntime();
  assert.equal(none.callFromClient('getTasks').needsSetup, true);
  assert.equal(none.callFromClient('getProjectPlan').needsSetup, true);
  assert.match(none.callFromClient('createTask', { taskName: 'A', startDate: '2026-01-01', endDate: '2026-01-02' }).error, /Run Setup Project first/);
  assert.match(none.callFromClient('updateTaskProgress', 'TSK001', 10, '').error, /Run Setup Project first/);
  assert.match(none.callFromClient('generateGanttChart').error, /run Setup Project first/);
  assert.match(none.callFromClient('setTaskDependencies', 'TSK001', []).error, /run Setup Project first/);
});

test('menu items give feedback: help, setup, Gantt chart, critical path report and Update Progress', () => {
  const rt = emptyRuntime();
  rt.call('showHelp');
  assert.ok(rt.state.alerts.at(-1).prompt.includes('\n1. Setup Project'), 'help uses real line breaks');
  assert.ok(!rt.state.alerts.at(-1).prompt.includes('\\n'));

  rt.call('generateGanttChartFromMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /run Setup Project first/);
  rt.call('setupProject');
  assert.match(rt.state.alerts.at(-1).prompt, /Created Tasks, Team, Milestones, Project Dashboard/);
  rt.call('generateGanttChartFromMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /^Gantt chart drawn for 3 tasks on the "Gantt Chart" sheet\. 3 on the critical path, in red\.$/);
  assert.equal(rt.eval('SpreadsheetApp.getActiveSheet().getName()'), 'Gantt Chart');
  rt.call('createCriticalPathReportFromMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /3 of 3 tasks have zero slack/);

  rt.call('updateProjectProgress');
  assert.equal(rt.lastUi().type, 'sidebar');
  assert.match(rt.lastUi().html, /data-tab="tasks"/);
  assert.notEqual(rt.lastUi().width, 400, 'no width is set: Sheets sidebars are always 300 pixels wide');
  rt.call('openSidebar');
  assert.match(rt.lastUi().html, /<body data-tab="dashboard">/);
});
