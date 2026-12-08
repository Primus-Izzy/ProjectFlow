/**
 * ProjectFlow - Simple project planning and task management
 * Author: Isreal Oyarinde
 */

const CONFIG = {
  VERSION: '1.1.0',
  SHEETS: {
    TASKS: 'Tasks',
    TEAM: 'Team',
    MILESTONES: 'Milestones',
    DASHBOARD: 'Project Dashboard'
  },
  HEADERS: {
    TASKS: ['Task ID', 'Task Name', 'Description', 'Assignee', 'Start Date', 'End Date', 'Duration (Days)', 'Status', 'Priority', 'Progress %', 'Dependencies', 'Created Date'],
    TEAM: ['Member ID', 'Name', 'Role', 'Email', 'Department', 'Capacity (tasks)'],
    MILESTONES: ['Milestone ID', 'Milestone Name', 'Description', 'Target Date', 'Status', 'Dependencies', 'Notes']
  },
  HEADER_COLORS: { TASKS: '#34a853', TEAM: '#1976d2', MILESTONES: '#ff9800' },
  TASK_STATUSES: ['Not Started', 'In Progress', 'Completed', 'On Hold', 'Cancelled'],
  MILESTONE_STATUSES: ['Not Started', 'In Progress', 'Completed', 'At Risk'],
  PRIORITIES: ['Low', 'Medium', 'High', 'Critical'],
  SIDEBAR_TABS: ['dashboard', 'tasks', 'plan', 'create', 'team'],
  LIMITS: { NAME: 200, DESCRIPTION: 5000, PERSON: 100, TEXT: 200 }
};

/**
 * Creates menu when add-on is installed
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * Creates custom menu in the spreadsheet. Only builds the menu, so it also works in AuthMode.NONE.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createAddonMenu()
    .addItem('Open Project Manager', 'openSidebar')
    .addSeparator()
    .addItem('Setup Project', 'setupProject')
    .addItem('Create Gantt Chart', 'generateGanttChartFromMenu')
    .addItem('Critical Path Report', 'createCriticalPathReportFromMenu')
    .addItem('Update Progress', 'updateProjectProgress')
    .addItem('Help', 'showHelp')
    .addToUi();
}

/**
 * Opens the ProjectFlow sidebar. Sidebars are always 300 pixels wide in Sheets, so no width is set.
 * @param {string=} tab Tab to show first: dashboard, tasks, plan, create or team
 */
function openSidebar(tab) {
  const template = HtmlService.createTemplateFromFile('sidebar');
  template.initialTab = CONFIG.SIDEBAR_TABS.indexOf(tab) !== -1 ? tab : 'dashboard';
  SpreadsheetApp.getUi().showSidebar(template.evaluate().setTitle('ProjectFlow'));
}

/**
 * Shows help dialog
 */
function showHelp() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('ProjectFlow Help',
    'ProjectFlow helps you manage projects and tasks:\n\n' +
    '• Create and assign tasks\n' +
    '• Set deadlines and track progress\n' +
    '• Declare dependencies (the task IDs a task waits on)\n' +
    '• Compute the critical path and each task\'s slack\n' +
    '• Draw a Gantt chart as a stacked bar chart in the sheet\n' +
    '• Monitor workload per assignee\n' +
    '• Track project milestones\n\n' +
    'To start:\n' +
    '1. Setup Project creates the Tasks, Team, Milestones and Project Dashboard sheets with a few example rows. Sheets you already have are kept.\n' +
    '2. Open Project Manager: add tasks in Create, update progress and status in Tasks, see the critical path and edit dependencies in Plan, add people in Team.\n' +
    '3. Create Gantt Chart and Critical Path Report write their own sheets. Run them again after changes.\n\n' +
    'Dates use the spreadsheet time zone (File > Settings).',
    ui.ButtonSet.OK);
}

/**
 * Menu: Setup Project. Reports what was created (or why nothing was).
 */
function setupProject() {
  const result = setupProjectWorkspace();
  const ui = getUiSafe_();
  if (ui) {
    ui.alert(result.success ? 'Setup Complete' : 'Setup Not Completed', result.success ? result.message : result.error, ui.ButtonSet.OK);
  }
  return result;
}

/**
 * Sets up the project management system: creates the ProjectFlow sheets that are missing.
 * Existing ProjectFlow sheets and their data are kept (missing columns are added at the end), so
 * running setup again never erases anything. A sheet with one of these names that holds other
 * data stops the setup before anything is created.
 * @return {Object} Result object
 */
function setupProjectWorkspace() {
  return runAction_('Error setting up the project:', () => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const conflicts = ['TASKS', 'TEAM', 'MILESTONES'].filter(key => {
      const sheet = spreadsheet.getSheetByName(CONFIG.SHEETS[key]);
      if (!sheet || sheet.getLastRow() === 0) return false;
      return String(sheet.getRange(1, 1).getValue()).trim() !== CONFIG.HEADERS[key][0];
    }).map(key => CONFIG.SHEETS[key]);
    if (conflicts.length) {
      throw new Error(`This spreadsheet already has ${conflicts.map(name => `"${name}"`).join(', ')} with other data. ` +
        'Rename those sheets (or move your data) and run Setup Project again; ProjectFlow does not overwrite them.');
    }

    const timeZone = userTimeZone_();
    const created = [];
    const activeSheet = spreadsheet.getActiveSheet();
    ['TASKS', 'TEAM', 'MILESTONES'].forEach(key => {
      const existing = spreadsheet.getSheetByName(CONFIG.SHEETS[key]);
      if (existing && existing.getLastRow() > 0) {
        ensureHeaders_(existing, CONFIG.HEADERS[key]);
        return;
      }
      const sheet = existing || spreadsheet.insertSheet(CONFIG.SHEETS[key]);
      formatSheet_(sheet, key);
      created.push(CONFIG.SHEETS[key]);
    });
    addExampleRows_(created, timeZone);
    if (!spreadsheet.getSheetByName(CONFIG.SHEETS.DASHBOARD)) {
      setupDashboardSheet_(spreadsheet.insertSheet(CONFIG.SHEETS.DASHBOARD));
      created.push(CONFIG.SHEETS.DASHBOARD);
    }
    if (activeSheet) spreadsheet.setActiveSheet(activeSheet);

    return {
      success: true,
      created: created,
      message: created.length ?
        `Created ${created.join(', ')}. ${created.indexOf(CONFIG.SHEETS.TASKS) !== -1 ? 'The rows marked "Example" show how to fill them in; edit or delete them. ' : ''}Open Project Manager to add tasks.` :
        'Your project sheets were already set up; nothing was changed.'
    };
  });
}

/**
 * Creates a new task
 * @param {Object} taskData taskName, description, assignee, startDate and endDate (YYYY-MM-DD),
 *     priority, status, progress (0-100), dependencies ("TSK001, TSK002")
 * @return {Object} Result object
 */
function createTask(taskData) {
  return runAction_('Error creating task:', () => {
    const data = taskData || {};
    const table = readTable_(CONFIG.SHEETS.TASKS);
    if (!table) throw new Error('Tasks sheet not found. Run Setup Project first.');
    const timeZone = userTimeZone_();
    const name = cleanText_(data.taskName, CONFIG.LIMITS.NAME, 'Task name');
    if (!name) throw new Error('Please enter a task name.');
    const start = parseDateInput_(data.startDate, timeZone, 'Start date', true);
    const end = parseDateInput_(data.endDate, timeZone, 'End date', true);
    if (dayKey_(end, timeZone) < dayKey_(start, timeZone)) throw new Error('The end date is before the start date.');
    const progress = data.progress === undefined || data.progress === null || data.progress === '' ? 0 : parseProgress_(data.progress);
    const status = data.status ? requireOption_(data.status, CONFIG.TASK_STATUSES, 'status') : statusForProgress_(progress, 'Not Started');
    const priority = data.priority ? requireOption_(data.priority, CONFIG.PRIORITIES, 'priority') : 'Medium';

    // Dependencies are validated before the row is written: an ID that does not
    // exist is refused rather than stored and then quietly ignored by the
    // critical-path pass. A brand new task has no successors, so it cannot
    // close a loop; setTaskDependencies() is where cycles are checked.
    const requested = parseDependencyList_(data.dependencies || '').filter((id, index, all) => all.indexOf(id) === index);
    let dependencyLabel = '';
    if (requested.length) {
      const existing = readProjectTasks_();
      if (!existing.ok) throw new Error(existing.error);

      const known = {};
      existing.tasks.forEach(function(t) { known[t.id] = t; });

      const unknown = requested.filter(function(d) { return !known[d]; });
      if (unknown.length) {
        throw new Error('Unknown dependency task ID: ' + unknown.join(', ') + '. Use IDs from the Tasks sheet, such as TSK001.');
      }
      dependencyLabel = requested.map(function(d) { return known[d].displayId; }).join(', ');
    }

    const taskId = generateTaskId(table.sheet);
    const rowNumber = appendRecord_(table, {
      'Task ID': taskId,
      'Task Name': asText_(name),
      'Description': asText_(cleanText_(data.description, CONFIG.LIMITS.DESCRIPTION, 'Description')),
      'Assignee': asText_(cleanText_(data.assignee, CONFIG.LIMITS.PERSON, 'Assignee')),
      'Start Date': start,
      'End Date': end,
      'Status': status,
      'Priority': priority,
      'Progress %': progress,
      'Dependencies': dependencyLabel,
      'Created Date': new Date()
    });
    setDurationFormula_(table, rowNumber);
    return { success: true, taskId: taskId, message: `Task ${taskId} "${name}" created.` };
  });
}

/**
 * Gets all tasks as plain data for the sidebar (google.script.run cannot send Date objects).
 * @return {Object} { success, tasks, today } or { success: false, needsSetup, error }
 */
function getTasks() {
  try {
    const table = readTable_(CONFIG.SHEETS.TASKS);
    if (!table) return { success: false, needsSetup: true, error: 'Tasks sheet not found. Run Setup Project first.' };
    const timeZone = userTimeZone_();
    const todayKey = dayKey_(new Date(), timeZone);
    const tasks = table.rows.map(row => taskFromRecord_(row.record, row.rowNumber, timeZone, todayKey)).filter(task => task.id);
    annotateDependencies_(tasks);
    return { success: true, tasks: tasks.map(serializeTask_), today: todayKey };
  } catch (error) {
    console.error('Error reading tasks:', errorMessage_(error));
    return { success: false, error: errorMessage_(error) };
  }
}

/**
 * Updates task progress and/or status. Completed sets progress to 100%, Not Started to 0%;
 * a progress of 100% completes the task and other progress moves Not Started or Completed tasks
 * to In Progress. On Hold and Cancelled tasks keep their status.
 * @param {string} taskId
 * @param {?number} progress 0-100, or null to keep it
 * @param {string=} status New status, or empty to derive it from the progress
 * @return {Object} Result object
 */
function updateTaskProgress(taskId, progress, status) {
  return runAction_('Error updating task:', () => {
    const table = readTable_(CONFIG.SHEETS.TASKS);
    if (!table) throw new Error('Tasks sheet not found. Run Setup Project first.');
    const id = String(taskId === undefined || taskId === null ? '' : taskId).trim().toUpperCase();
    const row = table.rows.find(r => String(r.record['Task ID'] === undefined ? '' : r.record['Task ID']).trim().toUpperCase() === id);
    if (!id || !row) throw new Error('Task not found. It may have been deleted; refresh the list.');
    const timeZone = userTimeZone_();
    const task = taskFromRecord_(row.record, row.rowNumber, timeZone, '');
    let newProgress = progress === undefined || progress === null || progress === '' ? task.progress : parseProgress_(progress);
    let newStatus;
    if (status) {
      newStatus = requireOption_(status, CONFIG.TASK_STATUSES, 'status');
      if (newStatus === 'Completed') newProgress = 1;
      if (newStatus === 'Not Started') newProgress = 0;
    } else {
      newStatus = statusForProgress_(newProgress, task.status);
    }
    updateCells_(table, row.rowNumber, { 'Progress %': newProgress, 'Status': newStatus });
    return {
      success: true,
      progress: Math.round(newProgress * 100),
      status: newStatus,
      message: `${task.id} is ${newStatus.toLowerCase()} (${Math.round(newProgress * 100)}%).`
    };
  });
}

/**
 * Gets team members with their live workload, computed from the Tasks sheet.
 * @return {Object} { success, members } or { success: false, needsSetup, error }
 */
function getTeamMembers() {
  try {
    const table = readTable_(CONFIG.SHEETS.TEAM);
    if (!table) return { success: false, needsSetup: true, error: 'Team sheet not found. Run Setup Project first, or add a member below.' };
    const timeZone = userTimeZone_();
    const todayKey = dayKey_(new Date(), timeZone);
    const tasksTable = readTable_(CONFIG.SHEETS.TASKS);
    const tasks = tasksTable ? tasksTable.rows.map(row => taskFromRecord_(row.record, row.rowNumber, timeZone, todayKey)).filter(task => task.id) : [];
    const members = table.rows.map(row => memberFromRecord_(row.record)).filter(member => member.name).map(member => {
      const mine = tasks.filter(task => task.assignee && task.assignee.toLowerCase() === member.name.toLowerCase());
      const active = mine.filter(task => isOpenStatus_(task.status));
      member.activeTasks = active.length;
      member.inProgressTasks = active.filter(task => task.status === 'In Progress').length;
      member.overdueTasks = active.filter(task => task.overdue).length;
      member.workload = member.capacity ? Math.round(active.length / member.capacity * 100) : null;
      return member;
    });
    return { success: true, members: members };
  } catch (error) {
    console.error('Error reading team:', errorMessage_(error));
    return { success: false, error: errorMessage_(error) };
  }
}

/**
 * Adds a team member (creates the Team sheet if needed). Member IDs are never reused.
 * @param {Object} memberData name, role, email, department, capacity (open tasks they can take on)
 * @return {Object} Result object
 */
function addTeamMember(memberData) {
  return runAction_('Error adding team member:', () => {
    const data = memberData || {};
    const name = cleanText_(data.name, CONFIG.LIMITS.PERSON, 'Name');
    if (!name) throw new Error('Please enter a name.');
    const email = cleanText_(data.email, CONFIG.LIMITS.TEXT, 'Email');
    if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw new Error(`"${email}" is not a valid email address.`);
    let capacity = '';
    if (data.capacity !== undefined && data.capacity !== null && String(data.capacity).trim() !== '') {
      capacity = Number(data.capacity);
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000) throw new Error('Capacity must be a whole number of tasks (1 or more), or empty.');
    }
    let table = readTable_(CONFIG.SHEETS.TEAM);
    if (!table) {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet(CONFIG.SHEETS.TEAM);
      formatSheet_(sheet, 'TEAM');
      table = readTable_(CONFIG.SHEETS.TEAM);
    }
    const members = table.rows.map(row => memberFromRecord_(row.record));
    if (members.some(member => member.name.toLowerCase() === name.toLowerCase())) throw new Error(`${name} is already on the team.`);
    const memberId = nextRecordId_(table.sheet, 'TM', 3);
    appendRecord_(table, {
      'Member ID': memberId,
      'Name': asText_(name),
      'Role': asText_(cleanText_(data.role, CONFIG.LIMITS.TEXT, 'Role')),
      'Email': email,
      'Department': asText_(cleanText_(data.department, CONFIG.LIMITS.TEXT, 'Department')),
      'Capacity (tasks)': capacity
    });
    return { success: true, memberId: memberId, message: `Added ${name} to the team.` };
  });
}

/**
 * Gets project summary statistics and milestones, as plain data.
 * @return {Object}
 */
function getProjectSummary() {
  try {
    const table = readTable_(CONFIG.SHEETS.TASKS);
    if (!table) return { success: false, needsSetup: true, error: 'Tasks sheet not found. Run Setup Project to create your project sheets.' };
    const timeZone = userTimeZone_();
    const todayKey = dayKey_(new Date(), timeZone);
    const weekEnd = shiftDayKey_(todayKey, 7);
    const tasks = table.rows.map(row => taskFromRecord_(row.record, row.rowNumber, timeZone, todayKey)).filter(task => task.id);
    const counted = tasks.filter(task => task.status !== 'Cancelled');
    const count = status => tasks.filter(task => task.status === status).length;
    const summary = {
      totalTasks: tasks.length,
      completedTasks: count('Completed'),
      inProgressTasks: count('In Progress'),
      notStartedTasks: count('Not Started'),
      onHoldTasks: count('On Hold'),
      cancelledTasks: count('Cancelled'),
      overdueTasks: tasks.filter(task => task.overdue).length,
      dueThisWeek: tasks.filter(task => isOpenStatus_(task.status) && task.endKey && task.endKey >= todayKey && task.endKey <= weekEnd).length,
      averageProgress: counted.length ? Math.round(counted.reduce((sum, task) => sum + task.progress, 0) / counted.length * 1000) / 10 : 0
    };
    const milestonesTable = readTable_(CONFIG.SHEETS.MILESTONES);
    const milestones = milestonesTable ? milestonesTable.rows.map(row => milestoneFromRecord_(row.record, timeZone, todayKey))
      .filter(milestone => milestone.name)
      .sort((a, b) => (a.targetKey || '9999') < (b.targetKey || '9999') ? -1 : 1)
      .map(serializeMilestone_) : [];
    return { success: true, summary: summary, milestones: milestones, today: todayKey };
  } catch (error) {
    console.error('Error reading summary:', errorMessage_(error));
    return { success: false, error: errorMessage_(error) };
  }
}

/**
 * Planning engine: dependencies, critical path, workload
 *
 * Every function in this section reads the Tasks sheet exactly once, through
 * readProjectTasks_(). Nothing here reads or writes a cell inside a loop.
 */

/** Title written into A1 of the sheets ProjectFlow generates, so a rebuild can
 * tell its own output apart from a sheet the user created by hand. */
const GANTT_SHEET_NAME = 'Gantt Chart';
const GANTT_SHEET_MARKER = 'ProjectFlow Gantt';
const CRITICAL_PATH_SHEET_NAME = 'Critical Path';
const CRITICAL_PATH_MARKER = 'ProjectFlow Critical Path';

/**
 * Splits a Dependencies cell into normalised task IDs.
 * Commas, semicolons and whitespace all separate, because people type all three.
 * @param {*} value - Raw cell value
 * @return {Array<string>} Upper-cased task IDs, empties removed
 */
function parseDependencyList_(value) {
  if (value === null || value === undefined) return [];
  return String(value)
    .split(/[,;\s]+/)
    .map(function(id) { return id.trim().toUpperCase(); })
    .filter(function(id) { return id.length > 0; });
}

/**
 * Whole days from start to end counting both endpoints, so a task that starts
 * and ends on the same day lasts one day. Counted on calendar days (yyyy-MM-dd
 * keys in the spreadsheet's time zone), so a daylight-saving change between the
 * two dates, which makes that day 23 or 25 hours long, cannot lose or add a day.
 * @param {string} startKey - yyyy-MM-dd
 * @param {string} endKey - yyyy-MM-dd
 * @return {number}
 */
function inclusiveDays_(startKey, endKey) {
  return daysBetweenKeys_(startKey, endKey) + 1;
}

/**
 * Formats a date for the sidebar. Returns '' for a missing date rather than
 * inventing one.
 * @param {Date|null} date
 * @return {string} yyyy-MM-dd, or ''
 */
function formatPlanDate_(date) {
  if (!date) return '';
  return Utilities.formatDate(date, userTimeZone_(), 'yyyy-MM-dd');
}

/** A cancelled task takes no time and holds nothing up, so the plan leaves it out. */
function isCancelled_(task) {
  return String(task && task.status ? task.status : '').trim().toLowerCase() === 'cancelled';
}

/**
 * Reads the whole Tasks sheet in one call and returns it as task objects plus
 * the column positions a writer needs. Dates are read as calendar days in the
 * spreadsheet's time zone; start and end are midnight of those days.
 * @return {Object} { ok, error, needsSetup, sheet, columns, tasks, timeZone, todayKey }
 */
function readProjectTasks_() {
  const table = readTable_(CONFIG.SHEETS.TASKS);
  if (!table) {
    return { ok: false, needsSetup: true, error: 'Tasks sheet not found. Please run Setup Project first.' };
  }
  const timeZone = userTimeZone_();
  const todayKey = dayKey_(new Date(), timeZone);
  if (table.sheet.getLastRow() < 1) {
    return { ok: true, sheet: table.sheet, columns: {}, tasks: [], timeZone: timeZone, todayKey: todayKey };
  }

  const at = function(name) { return table.headers.indexOf(name); };
  const columns = {
    id: at('Task ID'),
    name: at('Task Name'),
    assignee: at('Assignee'),
    start: at('Start Date'),
    end: at('End Date'),
    duration: at('Duration (Days)'),
    status: at('Status'),
    priority: at('Priority'),
    progress: at('Progress %'),
    dependencies: at('Dependencies')
  };

  if (columns.id === -1 || columns.name === -1) {
    return { ok: false, error: 'The Tasks sheet is missing its "Task ID" or "Task Name" column. Please run Setup Project.' };
  }

  const tasks = [];
  table.rows.forEach(function(row) {
    const task = taskFromRecord_(row.record, row.rowNumber, timeZone, todayKey);
    if (!task.id) return;

    // Duration comes from the dates when both are present. The Duration column
    // holds a formula, so it is only a fallback for rows without valid dates.
    let duration = task.duration || 0;
    if (duration <= 0 && columns.duration !== -1) {
      const stated = Number(row.record['Duration (Days)']);
      duration = (isNaN(stated) || stated <= 0) ? 0 : Math.round(stated);
    }
    const durationKnown = duration > 0;
    if (!durationKnown) duration = 1;

    tasks.push({
      rowNumber: row.rowNumber,
      id: task.id.toUpperCase(),
      displayId: task.id,
      name: task.name,
      assignee: task.assignee,
      status: task.status,
      priority: task.priority,
      progress: task.progress,
      startKey: task.startKey,
      endKey: task.endKey,
      start: task.startKey ? dateFromKey_(task.startKey, timeZone) : null,
      end: task.endKey ? dateFromKey_(task.endKey, timeZone) : null,
      duration: duration,
      durationKnown: durationKnown,
      overdue: task.overdue,
      dependencies: task.dependencies
    });
  });

  return { ok: true, sheet: table.sheet, columns: columns, tasks: tasks, timeZone: timeZone, todayKey: todayKey };
}

/**
 * Critical path method over the dependency graph.
 *
 * Dependencies are finish-to-start: a task cannot begin until every task it
 * lists has finished. Forward pass gives earliest start/finish, backward pass
 * gives latest start/finish, and slack is the difference. Tasks with zero slack
 * are on the critical path — delaying any of them delays the project.
 *
 * A dependency that names a task which does not exist is reported, not
 * silently ignored, and a cycle is reported instead of being followed forever.
 * Cancelled tasks are left out of the network (and waiting on one holds nothing
 * up) unless includeCancelled is set, which the dependency editor uses so that a
 * loop through a cancelled task is still refused.
 *
 * @param {Array<Object>} tasks - Tasks from readProjectTasks_()
 * @param {boolean=} includeCancelled - Plan cancelled tasks too
 * @return {Object} schedule, issues and the critical path
 */
function computeCriticalPath_(tasks, includeCancelled) {
  const byId = {};
  tasks.forEach(function(t) { byId[t.id] = t; });

  const active = includeCancelled ? tasks : tasks.filter(function(t) { return !isCancelled_(t); });
  const cancelled = includeCancelled ? [] : tasks.filter(isCancelled_).map(function(t) { return t.displayId; });
  const missingDependencies = [];
  const selfReferences = [];
  const predecessors = {};
  const successors = {};
  const indegree = {};

  active.forEach(function(t) {
    predecessors[t.id] = [];
    successors[t.id] = [];
    indegree[t.id] = 0;
  });

  active.forEach(function(t) {
    t.dependencies.forEach(function(dep) {
      if (dep === t.id) {
        selfReferences.push(t.displayId);
        return;
      }
      if (!byId[dep]) {
        missingDependencies.push({ taskId: t.displayId, taskName: t.name, missingId: dep });
        return;
      }
      if (!predecessors[dep]) return; // a cancelled task holds nothing up
      if (predecessors[t.id].indexOf(dep) !== -1) return;
      predecessors[t.id].push(dep);
      successors[dep].push(t.id);
      indegree[t.id]++;
    });
  });

  // Kahn topological sort. Anything left unvisited sits on a cycle.
  const queue = [];
  active.forEach(function(t) { if (indegree[t.id] === 0) queue.push(t.id); });

  const order = [];
  const visited = {};
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    visited[id] = true;
    successors[id].forEach(function(s) {
      indegree[s]--;
      if (indegree[s] === 0) queue.push(s);
    });
  }

  // Kahn leaves behind the tasks on a loop and everything that waits on one.
  // Only the tasks that can reach themselves are on the loop, so only those are
  // named: a task that merely waits on a loop is not part of the fix.
  const stuck = {};
  active.forEach(function(t) { if (!visited[t.id]) stuck[t.id] = true; });
  const reachesItself = function(start) {
    const seen = {};
    const stack = successors[start].filter(function(s) { return stuck[s]; });
    while (stack.length) {
      const id = stack.pop();
      if (id === start) return true;
      if (seen[id]) continue;
      seen[id] = true;
      successors[id].forEach(function(s) { if (stuck[s]) stack.push(s); });
    }
    return false;
  };
  const cycleMembers = active
    .filter(function(t) { return stuck[t.id] && reachesItself(t.id); })
    .map(function(t) { return t.displayId; });

  if (cycleMembers.length) {
    return {
      hasCycle: true,
      cycleMembers: cycleMembers,
      missingDependencies: missingDependencies,
      selfReferences: selfReferences,
      scheduleViolations: [],
      cancelled: cancelled,
      nodes: [],
      projectDuration: 0,
      criticalPath: []
    };
  }

  // Forward pass: earliest start is the latest finish of everything it waits on.
  const earliestStart = {};
  const earliestFinish = {};
  order.forEach(function(id) {
    let start = 0;
    predecessors[id].forEach(function(p) {
      if (earliestFinish[p] > start) start = earliestFinish[p];
    });
    earliestStart[id] = start;
    earliestFinish[id] = start + byId[id].duration;
  });

  let projectDuration = 0;
  order.forEach(function(id) {
    if (earliestFinish[id] > projectDuration) projectDuration = earliestFinish[id];
  });

  // Backward pass: latest finish is the earliest latest-start of its successors.
  const latestStart = {};
  const latestFinish = {};
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    let finish = projectDuration;
    successors[id].forEach(function(s) {
      if (latestStart[s] < finish) finish = latestStart[s];
    });
    latestFinish[id] = finish;
    latestStart[id] = finish - byId[id].duration;
  }

  const nodes = order.map(function(id) {
    const t = byId[id];
    const slack = latestStart[id] - earliestStart[id];
    return {
      id: t.displayId,
      name: t.name,
      assignee: t.assignee,
      status: t.status,
      duration: t.duration,
      durationKnown: t.durationKnown,
      earliestStart: earliestStart[id],
      earliestFinish: earliestFinish[id],
      latestStart: latestStart[id],
      latestFinish: latestFinish[id],
      slack: slack,
      critical: slack === 0,
      dependsOn: predecessors[id].map(function(p) { return byId[p].displayId; })
    };
  });

  nodes.sort(function(a, b) { return a.earliestStart - b.earliestStart; });

  // Planned dates that contradict a declared dependency: the successor is
  // scheduled to start on or before the day its predecessor finishes.
  const scheduleViolations = [];
  active.forEach(function(t) {
    predecessors[t.id].forEach(function(p) {
      const pred = byId[p];
      if (t.start && pred.end && t.start.getTime() <= pred.end.getTime()) {
        scheduleViolations.push({
          taskId: t.displayId,
          taskName: t.name,
          dependsOn: pred.displayId,
          predecessorEnd: formatPlanDate_(pred.end),
          plannedStart: formatPlanDate_(t.start)
        });
      }
    });
  });

  return {
    hasCycle: false,
    cycleMembers: [],
    missingDependencies: missingDependencies,
    selfReferences: selfReferences,
    scheduleViolations: scheduleViolations,
    cancelled: cancelled,
    nodes: nodes,
    projectDuration: projectDuration,
    criticalPath: nodes.filter(function(n) { return n.critical; })
  };
}

/**
 * Workload per assignee, counted from the task rows themselves. A task is
 * overdue once its end date is before today (in the spreadsheet's time zone);
 * cancelled tasks are counted but are not open work.
 * @param {Array<Object>} tasks - Tasks from readProjectTasks_()
 * @param {string} todayKey - Today as yyyy-MM-dd
 * @return {Array<Object>} One row per assignee, busiest first
 */
function workloadByAssignee_(tasks, todayKey) {
  const byPerson = {};

  tasks.forEach(function(t) {
    const who = t.assignee ? t.assignee : 'Unassigned';
    const key = who.toLowerCase();
    if (!byPerson[key]) {
      byPerson[key] = { assignee: who, totalTasks: 0, openTasks: 0, completedTasks: 0, cancelledTasks: 0, overdueTasks: 0, openDays: 0 };
    }
    const entry = byPerson[key];
    entry.totalTasks++;
    if (t.status === 'Completed') {
      entry.completedTasks++;
    } else if (isCancelled_(t)) {
      entry.cancelledTasks++;
    } else {
      entry.openTasks++;
      if (t.durationKnown) entry.openDays += t.duration;
      if (t.endKey && t.endKey < todayKey) entry.overdueTasks++;
    }
  });

  return Object.keys(byPerson)
    .map(function(k) { return byPerson[k]; })
    .sort(function(a, b) { return b.openDays - a.openDays || b.openTasks - a.openTasks; });
}

/**
 * Everything the sidebar's Plan tab needs, from a single read of the sheet:
 * the critical path, the slack on every task, the dependency problems found,
 * workload per assignee, and every task's current dependencies for the editor
 * (listed separately, so the editor still works when a loop blocks the plan).
 * @return {Object} Result object
 */
function getProjectPlan() {
  try {
    const read = readProjectTasks_();
    if (!read.ok) {
      return { success: false, needsSetup: !!read.needsSetup, error: read.error };
    }
    if (!read.tasks.length) {
      return {
        success: true,
        taskCount: 0,
        cancelledCount: 0,
        projectDuration: 0,
        hasCycle: false,
        cycleMembers: [],
        missingDependencies: [],
        selfReferences: [],
        scheduleViolations: [],
        nodes: [],
        criticalPath: [],
        workload: [],
        tasks: []
      };
    }

    const plan = computeCriticalPath_(read.tasks);

    return {
      success: true,
      taskCount: read.tasks.length - plan.cancelled.length,
      cancelledCount: plan.cancelled.length,
      projectDuration: plan.projectDuration,
      hasCycle: plan.hasCycle,
      cycleMembers: plan.cycleMembers,
      missingDependencies: plan.missingDependencies,
      selfReferences: plan.selfReferences,
      scheduleViolations: plan.scheduleViolations,
      nodes: plan.nodes,
      criticalPath: plan.criticalPath,
      workload: workloadByAssignee_(read.tasks, read.todayKey),
      tasks: read.tasks.map(function(t) {
        return { id: t.displayId, key: t.id, name: t.name, status: t.status, dependencies: t.dependencies };
      })
    };
  } catch (error) {
    return { success: false, error: errorMessage_(error) };
  }
}

/**
 * Replaces the dependency list of one task, refusing anything that would make
 * the graph unusable: an unknown task ID, a self-reference, or a cycle.
 * @param {string} taskId - The task being edited
 * @param {Array<string>|string} dependencyIds - Task IDs it must wait on
 * @return {Object} Result object
 */
function setTaskDependencies(taskId, dependencyIds) {
  return runAction_('Error saving dependencies:', function() {
    const read = readProjectTasks_();
    if (!read.ok) throw new Error(read.error);
    if (read.columns.dependencies === -1) {
      throw new Error('The Tasks sheet has no "Dependencies" column. Please run Setup Project.');
    }

    const wanted = (Array.isArray(dependencyIds)
      ? dependencyIds.map(function(d) { return String(d).trim().toUpperCase(); }).filter(function(d) { return d; })
      : parseDependencyList_(dependencyIds)).filter(function(d, index, all) { return all.indexOf(d) === index; });

    const target = read.tasks.filter(function(t) { return t.id === String(taskId).trim().toUpperCase(); })[0];
    if (!target) throw new Error('Task ' + taskId + ' was not found.');

    const known = {};
    read.tasks.forEach(function(t) { known[t.id] = t; });

    const unknown = wanted.filter(function(d) { return !known[d]; });
    if (unknown.length) {
      throw new Error('Unknown task ID: ' + unknown.join(', '));
    }
    if (wanted.indexOf(target.id) !== -1) {
      throw new Error('A task cannot depend on itself.');
    }

    // Try the change on a copy first, so an edit that would create a cycle is
    // rejected before anything is written. Cancelled tasks are included here:
    // a loop through one would come back the day it is reopened.
    const trial = read.tasks.map(function(t) {
      if (t.id !== target.id) return t;
      const clone = {};
      Object.keys(t).forEach(function(k) { clone[k] = t[k]; });
      clone.dependencies = wanted;
      return clone;
    });
    const check = computeCriticalPath_(trial, true);
    if (check.hasCycle) {
      throw new Error('That would create a circular dependency involving: ' + check.cycleMembers.join(', '));
    }

    const label = wanted.map(function(d) { return known[d].displayId; }).join(', ');
    read.sheet.getRange(target.rowNumber, read.columns.dependencies + 1).setValue(sanitizeCellValue_(label));

    return {
      success: true,
      message: label
        ? 'Task ' + target.displayId + ' now waits on ' + label + '.'
        : 'Task ' + target.displayId + ' no longer waits on anything.'
    };
  });
}

/**
 * Confirms before a generated sheet is rebuilt over content ProjectFlow did
 * not write. Sheets carrying our own marker in A1 are regenerated silently,
 * because there is nothing of the user's in them to lose.
 * @param {Spreadsheet} spreadsheet
 * @param {string} sheetName
 * @param {string} marker - Expected A1 value of a ProjectFlow-generated sheet
 * @return {Object} { proceed: boolean, message: string }
 */
function confirmGeneratedSheetRebuild_(spreadsheet, sheetName, marker) {
  const sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) return { proceed: true, message: '' };

  const rows = sheet.getLastRow();
  if (rows === 0) return { proceed: true, message: '' };
  if (String(sheet.getRange(1, 1).getValue()) === marker) return { proceed: true, message: '' };

  const ui = getUiSafe_();
  if (!ui) {
    return {
      proceed: false,
      message: 'A sheet named "' + sheetName + '" already exists with ' + rows +
        ' row' + (rows === 1 ? '' : 's') + ' that ProjectFlow did not create, and there is ' +
        'no UI available to confirm erasing it.'
    };
  }

  const response = ui.alert('Existing sheet will be erased',
    'The sheet "' + sheetName + '" holds ' + rows + ' row' + (rows === 1 ? '' : 's') +
    ' that ProjectFlow did not create. Rebuilding it erases that content ' +
    'permanently. Continue?',
    ui.ButtonSet.YES_NO);

  if (response !== ui.Button.YES) {
    return { proceed: false, message: 'Cancelled. No data was changed.' };
  }
  return { proceed: true, message: '' };
}

/**
 * Draws a real Gantt chart: a stacked bar chart on the Gantt Chart sheet.
 *
 * The first series is the offset from the project start and is painted the
 * chart's background colour, so only the task's duration is visible. That is
 * what makes the bars start at the right place, which a formatted table cannot
 * do. The duration sits in one of two columns, so tasks on the critical path are
 * drawn in red and the others in green. Offsets and durations are counted in
 * calendar days, so a daylight-saving change cannot shift a bar by a day.
 *
 * @return {Object} Result object
 */
function generateGanttChart() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const read = readProjectTasks_();
    if (!read.ok) return { success: false, needsSetup: !!read.needsSetup, error: read.error };

    const planned = read.tasks.filter(function(t) { return !isCancelled_(t); });
    const dated = planned.filter(function(t) { return t.startKey && t.endKey && t.endKey >= t.startKey; });
    if (!dated.length) {
      return { success: false, error: 'No task has both a start and an end date, so there is nothing to plot.' };
    }

    const guard = confirmGeneratedSheetRebuild_(spreadsheet, GANTT_SHEET_NAME, GANTT_SHEET_MARKER);
    if (!guard.proceed) {
      return { success: false, cancelled: true, error: guard.message, message: guard.message };
    }

    dated.sort(function(a, b) { return a.startKey < b.startKey ? -1 : a.startKey > b.startKey ? 1 : a.rowNumber - b.rowNumber; });
    const projectStartKey = dated[0].startKey;

    const plan = computeCriticalPath_(read.tasks);
    const criticalIds = {};
    plan.criticalPath.forEach(function(n) { criticalIds[n.id] = true; });

    let ganttSheet = spreadsheet.getSheetByName(GANTT_SHEET_NAME);
    if (!ganttSheet) {
      ganttSheet = spreadsheet.insertSheet(GANTT_SHEET_NAME);
    } else {
      ganttSheet.getCharts().forEach(function(chart) { ganttSheet.removeChart(chart); });
      ganttSheet.clear();
    }

    const headers = ['Task', 'Offset (days)', 'Not critical (days)', 'Critical path (days)', 'Start Date', 'End Date',
      'Duration (days)', 'Assignee', 'Status', 'Progress', 'On Critical Path'];
    let criticalCount = 0;
    const rows = dated.map(function(t) {
      const days = inclusiveDays_(t.startKey, t.endKey);
      const critical = !!criticalIds[t.displayId];
      if (critical) criticalCount++;
      return [
        t.name || t.displayId,
        daysBetweenKeys_(projectStartKey, t.startKey),
        critical ? 0 : days,
        critical ? days : 0,
        t.start,
        t.end,
        days,
        t.assignee,
        t.status,
        t.progress,
        critical ? 'Yes' : 'No'
      ];
    });

    // Three writes for the content: the marker, the header row, the data block.
    ganttSheet.getRange(1, 1).setValue(GANTT_SHEET_MARKER);
    ganttSheet.getRange(1, 1).setFontWeight('bold').setFontSize(12);
    ganttSheet.getRange(2, 1, 1, headers.length).setValues([headers]);
    ganttSheet.getRange(2, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#4285f4')
      .setFontColor('white');
    ganttSheet.getRange(3, 1, rows.length, headers.length).setValues(rows);
    // A zero in the two series columns draws nothing; it is shown as blank.
    ganttSheet.getRange(3, 3, rows.length, 2).setNumberFormat('0;-0;;@');
    ganttSheet.getRange(3, 5, rows.length, 2).setNumberFormat('yyyy-mm-dd');
    ganttSheet.getRange(3, 10, rows.length, 1).setNumberFormat('0%');
    ganttSheet.setFrozenRows(2);

    const chart = ganttSheet.newChart()
      .setChartType(Charts.ChartType.BAR)
      .addRange(ganttSheet.getRange(2, 1, rows.length + 1, 4))
      .setPosition(2, headers.length + 2, 0, 0)
      .setOption('title', 'Gantt — days from ' + projectStartKey + (criticalCount ? ' (red: critical path)' : ''))
      .setOption('isStacked', true)
      .setOption('legend', { position: 'none' })
      .setOption('width', 720)
      .setOption('height', Math.max(240, 28 * rows.length + 90))
      .setOption('hAxis', { title: 'Days from project start' })
      .setOption('series', {
        0: { color: '#ffffff' },
        1: { color: '#34a853' },
        2: { color: '#d93025' }
      })
      .build();
    ganttSheet.insertChart(chart);

    ganttSheet.autoResizeColumns(1, headers.length);
    ganttSheet.activate();

    const skipped = planned.length - dated.length;
    const notes = [];
    if (criticalCount) notes.push(criticalCount + ' on the critical path, in red');
    if (plan.hasCycle) notes.push('no critical path is marked because the dependencies form a loop (' + plan.cycleMembers.join(', ') + '); fix it in the Plan tab');
    if (skipped) notes.push(skipped + ' task' + (skipped === 1 ? '' : 's') + ' without valid start and end dates left out');
    if (plan.cancelled.length) notes.push(plan.cancelled.length + ' cancelled task' + (plan.cancelled.length === 1 ? '' : 's') + ' not drawn');
    return {
      success: true,
      message: 'Gantt chart drawn for ' + rows.length + ' task' + (rows.length === 1 ? '' : 's') +
        ' on the "' + GANTT_SHEET_NAME + '" sheet.' + (notes.length ? ' ' + notes.join('; ') + '.' : ''),
      taskCount: rows.length,
      criticalCount: criticalCount,
      skipped: skipped,
      cancelled: plan.cancelled.length
    };

  } catch (error) {
    return { success: false, error: errorMessage_(error) };
  }
}

/**
 * Writes the critical path analysis to its own sheet: every task with its
 * earliest and latest start and finish, its slack, and whether it is critical.
 * @return {Object} Result object
 */
function createCriticalPathReport() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const read = readProjectTasks_();
    if (!read.ok) return { success: false, needsSetup: !!read.needsSetup, error: read.error };
    if (!read.tasks.length) {
      return { success: false, error: 'There are no tasks to analyse yet.' };
    }

    const plan = computeCriticalPath_(read.tasks);
    if (plan.hasCycle) {
      return {
        success: false,
        error: 'These tasks depend on each other in a circle, so no schedule exists: ' +
          plan.cycleMembers.join(', ')
      };
    }
    if (!plan.nodes.length) {
      return { success: false, error: 'Every task is cancelled, so there is nothing to schedule.' };
    }

    const guard = confirmGeneratedSheetRebuild_(spreadsheet, CRITICAL_PATH_SHEET_NAME, CRITICAL_PATH_MARKER);
    if (!guard.proceed) {
      return { success: false, cancelled: true, error: guard.message, message: guard.message };
    }

    let sheet = spreadsheet.getSheetByName(CRITICAL_PATH_SHEET_NAME);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(CRITICAL_PATH_SHEET_NAME);
    } else {
      sheet.clear();
    }

    const headers = ['Task ID', 'Task Name', 'Waits On', 'Duration (Days)',
      'Earliest Start (Day)', 'Earliest Finish (Day)', 'Latest Start (Day)',
      'Latest Finish (Day)', 'Slack (Days)', 'On Critical Path'];

    const rows = plan.nodes.map(function(n) {
      return [
        n.id, n.name, n.dependsOn.join(', '), n.duration,
        n.earliestStart, n.earliestFinish, n.latestStart, n.latestFinish,
        n.slack, n.critical ? 'Yes' : 'No'
      ];
    });

    sheet.getRange(1, 1).setValue(CRITICAL_PATH_MARKER);
    sheet.getRange(1, 1).setFontWeight('bold').setFontSize(12);
    sheet.getRange(2, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(2, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#34a853')
      .setFontColor('white');
    sheet.getRange(3, 1, rows.length, headers.length).setValues(rows);
    sheet.setFrozenRows(2);
    sheet.autoResizeColumns(1, headers.length);
    sheet.activate();

    const notes = [];
    if (plan.missingDependencies.length) {
      notes.push(plan.missingDependencies.length + ' dependency reference(s) name a task that does not exist');
    }
    if (plan.scheduleViolations.length) {
      notes.push(plan.scheduleViolations.length + ' task(s) are planned to start before a task they wait on finishes');
    }
    if (plan.cancelled.length) {
      notes.push(plan.cancelled.length + ' cancelled task(s) are left out');
    }

    return {
      success: true,
      projectDuration: plan.projectDuration,
      criticalCount: plan.criticalPath.length,
      message: 'Critical path written to "' + CRITICAL_PATH_SHEET_NAME + '": ' +
        plan.criticalPath.length + ' of ' + plan.nodes.length +
        ' tasks have zero slack, project length ' + plan.projectDuration + ' days.' +
        (notes.length ? ' Note: ' + notes.join('; ') + '.' : '')
    };
  } catch (error) {
    return { success: false, error: errorMessage_(error) };
  }
}

/**
 * Helper functions
 */

/**
 * Returns the spreadsheet UI, or null when there is no UI context
 * (installable triggers, API executions). Callers must treat null as
 * "cannot ask the user".
 */
function getUiSafe_() {
  try {
    return SpreadsheetApp.getUi();
  } catch (e) {
    return null;
  }
}

/**
 * Returns the next sequential record ID.
 * Takes the highest suffix already present in the ID column and the highest
 * ever issued (persisted in document properties), then adds one — so an ID
 * is never reused, even after rows are deleted. Callers hold the document lock.
 */
function nextRecordId_(sheet, prefix, padding) {
  let max = 0;

  if (sheet && sheet.getLastRow() > 1) {
    const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < values.length; i++) {
      const id = String(values[i][0] || '');
      if (id.indexOf(prefix) === 0) {
        const n = parseInt(id.substring(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    }
  }

  const props = PropertiesService.getDocumentProperties();
  const key = 'PROJECTFLOW_SEQ_' + prefix;
  const issued = parseInt(props.getProperty(key) || '0', 10);
  if (!isNaN(issued) && issued > max) max = issued;

  const next = max + 1;
  props.setProperty(key, String(next));

  return prefix + String(next).padStart(padding, '0');
}

function generateTaskId(sheet) {
  return nextRecordId_(sheet, 'TSK', 3);
}

/**
 * Menu action handlers
 */

/**
 * Menu: Update Progress opens the sidebar on the Tasks tab, where progress and status are changed.
 */
function updateProjectProgress() {
  openSidebar('tasks');
}

/**
 * Menu wrapper for generateGanttChart.
 *
 * generateGanttChart is a sidebar API function: it hands a result object back to
 * google.script.run. Wired straight to a menu item that object went nowhere,
 * so clicking "Create Gantt Chart" did nothing the user could see, including
 * when it failed. This reports the outcome either way.
 */
function generateGanttChartFromMenu() {
  var ui = SpreadsheetApp.getUi();
  var result;

  try {
    result = generateGanttChart();
  } catch (error) {
    ui.alert('Create Gantt Chart', 'That did not finish: ' + (error && error.message ? error.message : error), ui.ButtonSet.OK);
    return;
  }

  // A declined confirmation is the user's own answer, not something to report back at them.
  if (result && result.cancelled) return;

  if (result && result.success === false) {
    ui.alert('Create Gantt Chart', String(result.error || result.message || 'That did not complete.'), ui.ButtonSet.OK);
    return;
  }

  var note = result && (result.message || result.summary);
  ui.alert('Create Gantt Chart', String(note || 'Done.'), ui.ButtonSet.OK);
}

/**
 * Menu wrapper for createCriticalPathReport.
 *
 * createCriticalPathReport is a sidebar API function: it hands a result object back to
 * google.script.run. Wired straight to a menu item that object went nowhere,
 * so clicking "Critical Path Report" did nothing the user could see, including
 * when it failed. This reports the outcome either way.
 */
function createCriticalPathReportFromMenu() {
  var ui = SpreadsheetApp.getUi();
  var result;

  try {
    result = createCriticalPathReport();
  } catch (error) {
    ui.alert('Critical Path Report', 'That did not finish: ' + (error && error.message ? error.message : error), ui.ButtonSet.OK);
    return;
  }

  // A declined confirmation is the user's own answer, not something to report back at them.
  if (result && result.cancelled) return;

  if (result && result.success === false) {
    ui.alert('Critical Path Report', String(result.error || result.message || 'That did not complete.'), ui.ButtonSet.OK);
    return;
  }

  var note = result && (result.message || result.summary);
  ui.alert('Critical Path Report', String(note || 'Done.'), ui.ButtonSet.OK);
}

/**
 * Neutralises spreadsheet formula injection on the way into a cell.
 *
 * A cell whose value starts with = + - or @ is a formula, not text. Anything
 * that reached this add-on from outside — something typed into a form, pasted
 * from a spreadsheet, imported from a file — would otherwise be written as a
 * LIVE formula: =IMPORTXML(...) can post a neighbouring cell to another site,
 * and =HYPERLINK(...) puts a link in the sheet that its owner never wrote.
 *
 * A leading apostrophe tells Sheets to store the value as literal text. The
 * apostrophe is a formatting marker, not part of the value, so what the user
 * typed is what they read back.
 */
function sanitizeCellValue_(value) {
  if (typeof value !== 'string') {
    return value;
  }
  // A plain number, signed or not, cannot be a formula. Left alone so "-2"
  // stays a number rather than becoming text.
  if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value.trim())) {
    return value;
  }
  // The formula parser ignores leading whitespace, so look past it.
  if (/^\s*[=+\-@]/.test(value)) {
    return "'" + value;
  }
  return value;
}

/**
 * sanitizeCellValue_ across one row.
 */
function sanitizeRowValues_(row) {
  return (row || []).map(sanitizeCellValue_);
}


/**
 * The timezone the user is actually looking at.
 *
 * Session.getScriptTimeZone() returns whatever the manifest pins, which is one
 * fixed zone for everyone. Rendering a date with it shows the wrong time to
 * every user outside that zone, and near midnight the wrong DAY — a wrong
 * invoice date, a wrong due date. The spreadsheet's own timezone is the one the
 * user set and the one the sheet displays, so dates are rendered in that.
 *
 * The script zone is used only where there is no active spreadsheet at all (an
 * installable trigger, an API execution), because nothing better exists there.
 */
function userTimeZone_() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss) return ss.getSpreadsheetTimeZone();
  } catch (error) {
    // no active spreadsheet; fall back below
  }
  return Session.getScriptTimeZone();
}

/**
 * Sheet setup
 */

function formatSheet_(sheet, key) {
  const headers = CONFIG.HEADERS[key];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold')
    .setBackground(CONFIG.HEADER_COLORS[key])
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  // Formats and drop-down lists cover every row of the sheet, not just the first 100.
  const rows = Math.max(sheet.getMaxRows() - 1, 1);
  const column = name => headers.indexOf(name) + 1;
  const list = (name, values) => sheet.getRange(2, column(name), rows, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(values).build());
  if (key === 'TASKS') {
    sheet.getRange(2, column('Start Date'), rows, 2).setNumberFormat('yyyy-mm-dd');
    // Progress is a FRACTION, not a percentage: the column is formatted 0% and
    // updateTaskProgress stores progress / 100. Seeding whole numbers here made
    // a brand-new project open at 10000% and 7500%.
    sheet.getRange(2, column('Progress %'), rows, 1).setNumberFormat('0%');
    sheet.getRange(2, column('Created Date'), rows, 1).setNumberFormat('yyyy-mm-dd hh:mm');
    list('Status', CONFIG.TASK_STATUSES);
    list('Priority', CONFIG.PRIORITIES);
  } else if (key === 'MILESTONES') {
    sheet.getRange(2, column('Target Date'), rows, 1).setNumberFormat('yyyy-mm-dd');
    list('Status', CONFIG.MILESTONE_STATUSES);
  }
  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Clearly labelled example rows, dated around today, for the sheets setup just created. Task and
 * member IDs come from the same generator as real records, so they are never issued twice, and
 * the example dependencies point at the example tasks.
 * @param {Array<string>} created Names of the sheets setup created
 * @param {string} timeZone
 */
function addExampleRows_(created, timeZone) {
  const today = dayKey_(new Date(), timeZone);
  const date = offset => dateFromKey_(shiftDayKey_(today, offset), timeZone);
  const taskIds = ['', '', ''];
  if (created.indexOf(CONFIG.SHEETS.TASKS) !== -1) {
    const table = readTable_(CONFIG.SHEETS.TASKS);
    [
      { 'Task Name': 'Example: Plan the project', 'Description': 'Example row - edit or delete it. Define scope and objectives.', 'Assignee': 'Example: Alex', 'Start Date': date(-10), 'End Date': date(-6), 'Status': 'Completed', 'Priority': 'High', 'Progress %': 1 },
      { 'Task Name': 'Example: Gather requirements', 'Description': 'Example row - edit or delete it.', 'Assignee': 'Example: Sam', 'Start Date': date(-5), 'End Date': date(4), 'Status': 'In Progress', 'Priority': 'High', 'Progress %': 0.5 },
      { 'Task Name': 'Example: Design the first version', 'Description': 'Example row - edit or delete it.', 'Assignee': 'Example: Alex', 'Start Date': date(5), 'End Date': date(18), 'Status': 'Not Started', 'Priority': 'Medium', 'Progress %': 0 }
    ].forEach((record, index) => {
      taskIds[index] = generateTaskId(table.sheet);
      record['Task ID'] = taskIds[index];
      record['Dependencies'] = index > 0 ? taskIds[index - 1] : '';
      record['Created Date'] = new Date();
      setDurationFormula_(table, appendRecord_(table, record));
    });
  }
  if (created.indexOf(CONFIG.SHEETS.TEAM) !== -1) {
    const table = readTable_(CONFIG.SHEETS.TEAM);
    [
      { 'Name': 'Example: Alex', 'Role': 'Project manager', 'Email': 'alex@example.com', 'Department': 'Example', 'Capacity (tasks)': 5 },
      { 'Name': 'Example: Sam', 'Role': 'Analyst', 'Email': 'sam@example.com', 'Department': 'Example', 'Capacity (tasks)': 3 }
    ].forEach(record => {
      record['Member ID'] = nextRecordId_(table.sheet, 'TM', 3);
      appendRecord_(table, record);
    });
  }
  if (created.indexOf(CONFIG.SHEETS.MILESTONES) !== -1) {
    const table = readTable_(CONFIG.SHEETS.MILESTONES);
    [
      { 'Milestone ID': 'MS001', 'Milestone Name': 'Example: Requirements signed off', 'Description': 'Example row - edit or delete it.', 'Target Date': date(4), 'Status': 'In Progress', 'Dependencies': taskIds[1] },
      { 'Milestone ID': 'MS002', 'Milestone Name': 'Example: Design approved', 'Description': 'Example row - edit or delete it.', 'Target Date': date(18), 'Status': 'Not Started', 'Dependencies': taskIds[2] }
    ].forEach(record => appendRecord_(table, record));
  }
}

function setupDashboardSheet_(sheet) {
  const rows = [
    ['Project Summary', ''],
    ['Total Tasks:', '=COUNTA(Tasks!A2:A)'],
    ['Completed Tasks:', '=COUNTIF(Tasks!H2:H,"Completed")'],
    ['In Progress Tasks:', '=COUNTIF(Tasks!H2:H,"In Progress")'],
    ['Overdue Tasks:', '=SUMPRODUCT(ISNUMBER(Tasks!F2:F)*(Tasks!F2:F<TODAY())*(Tasks!H2:H<>"Completed")*(Tasks!H2:H<>"Cancelled"))'],
    ['Project Progress:', '=IFERROR(AVERAGEIF(Tasks!H2:H,"<>Cancelled",Tasks!J2:J),0)'],
    ['Team Members:', '=COUNTA(Team!B2:B)'],
    ['', ''],
    ['Task Status Distribution', ''],
    ['Not Started:', '=COUNTIF(Tasks!H2:H,"Not Started")'],
    ['In Progress:', '=COUNTIF(Tasks!H2:H,"In Progress")'],
    ['Completed:', '=COUNTIF(Tasks!H2:H,"Completed")'],
    ['On Hold:', '=COUNTIF(Tasks!H2:H,"On Hold")'],
    ['Cancelled:', '=COUNTIF(Tasks!H2:H,"Cancelled")']
  ];
  sheet.getRange(1, 1, rows.length, 2).setValues(rows);
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  sheet.getRange(9, 1).setFontWeight('bold').setFontSize(14);
  sheet.getRange(6, 2).setNumberFormat('0%');
  sheet.autoResizeColumns(1, 2);
}

/**
 * Sheet access helpers (columns are found by their header)
 */

function readTable_(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return null;
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(header => String(header).trim());
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    if (values[i].every(cell => cell === '' || cell === null)) continue;
    const record = {};
    headers.forEach((header, index) => {
      if (header && !(header in record)) record[header] = values[i][index];
    });
    rows.push({ rowNumber: i + 1, record: record });
  }
  return { sheet: sheet, headers: headers, rows: rows };
}

function ensureHeaders_(sheet, required) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(header => String(header).trim());
  const missing = required.filter(header => headers.indexOf(header) === -1);
  if (missing.length) sheet.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]);
}

/** Append a row with each value under its header (formula-guarded); returns the new row number. */
function appendRecord_(table, record) {
  ensureHeaders_(table.sheet, Object.keys(record));
  const lastColumn = table.sheet.getLastColumn();
  table.headers = table.sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(header => String(header).trim());
  table.sheet.appendRow(sanitizeRowValues_(table.headers.map(header => (Object.prototype.hasOwnProperty.call(record, header) ? record[header] : ''))));
  return table.sheet.getLastRow();
}

/** Write only the changed cells, so formulas elsewhere in the row are kept. */
function updateCells_(table, rowNumber, changes) {
  Object.keys(changes).forEach(header => {
    const index = table.headers.indexOf(header);
    if (index !== -1) table.sheet.getRange(rowNumber, index + 1).setValue(changes[header]);
  });
}

/** Duration (Days) = End - Start + 1, as a formula so it follows edits in the sheet. */
function setDurationFormula_(table, rowNumber) {
  const duration = table.headers.indexOf('Duration (Days)');
  const start = table.headers.indexOf('Start Date');
  const end = table.headers.indexOf('End Date');
  if (duration === -1 || start === -1 || end === -1) return;
  const startCell = columnLetter_(start + 1) + rowNumber;
  const endCell = columnLetter_(end + 1) + rowNumber;
  table.sheet.getRange(rowNumber, duration + 1)
    .setFormula(`=IF(AND(ISNUMBER(${startCell}),ISNUMBER(${endCell})),DAYS(${endCell},${startCell})+1,"")`);
}

/**
 * Records
 */

function taskFromRecord_(record, rowNumber, timeZone, todayKey) {
  const startKey = dateKey_(record['Start Date'], timeZone);
  const endKey = dateKey_(record['End Date'], timeZone);
  const status = normalizeOption_(record['Status'], CONFIG.TASK_STATUSES) || 'Not Started';
  return {
    rowNumber: rowNumber,
    id: String(record['Task ID'] === undefined ? '' : record['Task ID']).trim(),
    name: textValue_(record['Task Name'], timeZone),
    description: textValue_(record['Description'], timeZone),
    assignee: textValue_(record['Assignee'], timeZone),
    startKey: startKey,
    endKey: endKey,
    duration: startKey && endKey && endKey >= startKey ? inclusiveDays_(startKey, endKey) : null,
    status: status,
    priority: normalizeOption_(record['Priority'], CONFIG.PRIORITIES) || 'Medium',
    progress: normalizeProgress_(record['Progress %']),
    dependencies: parseDependencyList_(record['Dependencies']),
    overdue: !!todayKey && isOpenStatus_(status) && !!endKey && endKey < todayKey,
    conflicts: [],
    waitingFor: []
  };
}

/** Tasks that start before a task they depend on ends, and open dependencies. */
function annotateDependencies_(tasks) {
  const byId = {};
  tasks.forEach(task => {
    byId[task.id.toUpperCase()] = task;
  });
  tasks.forEach(task => {
    task.dependencies.forEach(id => {
      const dependency = byId[id];
      if (!dependency) {
        task.conflicts.push(`Depends on ${id}, which is not in the Tasks sheet.`);
        return;
      }
      if (dependency.status === 'Cancelled') return; // a cancelled task holds nothing up
      if (dependency.status !== 'Completed') task.waitingFor.push(id);
      if (task.startKey && dependency.endKey && task.startKey <= dependency.endKey && task.status !== 'Completed') {
        task.conflicts.push(`Starts ${formatDayKey_(task.startKey, 'MMM d')}, before ${id} ends (${formatDayKey_(dependency.endKey, 'MMM d')}).`);
      }
    });
  });
}

function serializeTask_(task) {
  return {
    id: task.id,
    name: task.name,
    description: task.description,
    assignee: task.assignee,
    startDate: task.startKey,
    endDate: task.endKey,
    startLabel: task.startKey ? formatDayKey_(task.startKey, 'MMM d, yyyy') : '',
    endLabel: task.endKey ? formatDayKey_(task.endKey, 'MMM d, yyyy') : '',
    duration: task.duration,
    status: task.status,
    priority: task.priority,
    progress: Math.round(task.progress * 100),
    dependencies: task.dependencies,
    waitingFor: task.waitingFor,
    conflicts: task.conflicts,
    overdue: task.overdue
  };
}

function memberFromRecord_(record) {
  const capacity = Number(record['Capacity (tasks)']);
  return {
    id: String(record['Member ID'] === undefined ? '' : record['Member ID']).trim(),
    name: textValue_(record['Name'], ''),
    role: textValue_(record['Role'], ''),
    email: textValue_(record['Email'], ''),
    department: textValue_(record['Department'], ''),
    capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null
  };
}

function milestoneFromRecord_(record, timeZone, todayKey) {
  const targetKey = dateKey_(record['Target Date'], timeZone);
  const status = normalizeOption_(record['Status'], CONFIG.MILESTONE_STATUSES) || 'Not Started';
  return {
    id: String(record['Milestone ID'] === undefined ? '' : record['Milestone ID']).trim(),
    name: textValue_(record['Milestone Name'], timeZone),
    targetKey: targetKey,
    status: status,
    overdue: !!targetKey && status !== 'Completed' && targetKey < todayKey,
    daysLeft: targetKey ? daysBetweenKeys_(todayKey, targetKey) : null
  };
}

function serializeMilestone_(milestone) {
  return {
    id: milestone.id,
    name: milestone.name,
    targetDate: milestone.targetKey,
    targetLabel: milestone.targetKey ? formatDayKey_(milestone.targetKey, 'MMM d, yyyy') : '',
    status: milestone.status,
    overdue: milestone.overdue,
    daysLeft: milestone.daysLeft
  };
}

/**
 * Values
 */

function isOpenStatus_(status) {
  return status !== 'Completed' && status !== 'Cancelled';
}

/** Status after a progress change (when no status was chosen explicitly). */
function statusForProgress_(progress, currentStatus) {
  if (progress >= 1) return 'Completed';
  if (progress <= 0) return currentStatus === 'In Progress' || currentStatus === 'Completed' ? 'Not Started' : currentStatus;
  return currentStatus === 'Not Started' || currentStatus === 'Completed' ? 'In Progress' : currentStatus;
}

/** Progress as a fraction 0-1. Version 1.0 sometimes stored whole percentages (75 instead of 0.75). */
function normalizeProgress_(value) {
  const number = typeof value === 'number' ? value : parseFloat(String(value === null || value === undefined ? '' : value));
  if (!isFinite(number) || number <= 0) return 0;
  const fraction = number > 1 ? number / 100 : number;
  return Math.min(fraction, 1);
}

/** Progress entered as a percentage 0-100. */
function parseProgress_(value) {
  const number = Number(value);
  if (!isFinite(number) || number < 0 || number > 100) throw new Error('Progress must be a number from 0 to 100.');
  return Math.round(number) / 100;
}

function requireOption_(value, options, label) {
  const option = normalizeOption_(value, options);
  if (!option) throw new Error(`"${value}" is not a valid ${label}. Choose one of: ${options.join(', ')}.`);
  return option;
}

function normalizeOption_(value, options) {
  const key = String(value === null || value === undefined ? '' : value).trim().toLowerCase();
  return options.find(option => option.toLowerCase() === key) || '';
}

function cleanText_(value, maxLength, label) {
  const text = String(value === null || value === undefined ? '' : value).trim();
  if (text.length > maxLength) throw new Error(`${label} is too long (at most ${maxLength} characters).`);
  return text;
}

/** Store typed text as text, so "=..." is not a formula and "007" or "2026-01-01" stays as typed. */
function asText_(value) {
  const text = String(value === null || value === undefined ? '' : value);
  return text === '' ? '' : `'${text}`;
}

function textValue_(value, timeZone) {
  if (value === null || value === undefined) return '';
  if (isDate_(value)) return isNaN(value.getTime()) ? '' : Utilities.formatDate(value, timeZone || userTimeZone_(), 'yyyy-MM-dd');
  return String(value).trim();
}

/** Parse a date input (YYYY-MM-DD) as midnight in the spreadsheet's time zone. */
function parseDateInput_(value, timeZone, label, required) {
  const text = String(value === null || value === undefined ? '' : value).trim();
  if (!text) {
    if (required) throw new Error(`Please choose a ${label.toLowerCase()}.`);
    return '';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`${label} "${text}" is not a date (use YYYY-MM-DD).`);
  const date = Utilities.parseDate(text, timeZone, 'yyyy-MM-dd');
  if (Utilities.formatDate(date, timeZone, 'yyyy-MM-dd') !== text) throw new Error(`${label} "${text}" is not a valid calendar date.`);
  return date;
}

/** yyyy-MM-dd of a date cell (or of text typed as YYYY-MM-DD), else ''. */
function dateKey_(value, timeZone) {
  if (isDate_(value)) return isNaN(value.getTime()) ? '' : Utilities.formatDate(value, timeZone, 'yyyy-MM-dd');
  const text = String(value === null || value === undefined ? '' : value).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function dateFromKey_(key, timeZone) {
  return Utilities.parseDate(key, timeZone, 'yyyy-MM-dd');
}

function dayKey_(date, timeZone) {
  return Utilities.formatDate(date, timeZone, 'yyyy-MM-dd');
}

function dayKeyToUtc_(key) {
  const parts = key.split('-').map(Number);
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function shiftDayKey_(key, days) {
  const parts = key.split('-').map(Number);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days)).toISOString().slice(0, 10);
}

function daysBetweenKeys_(fromKey, toKey) {
  return Math.round((dayKeyToUtc_(toKey) - dayKeyToUtc_(fromKey)) / 86400000);
}

function formatDayKey_(key, pattern) {
  return Utilities.formatDate(new Date(dayKeyToUtc_(key)), 'UTC', pattern);
}

function columnLetter_(column) {
  let letters = '';
  for (let n = column; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters;
}

function isDate_(value) {
  return Object.prototype.toString.call(value) === '[object Date]';
}

function errorMessage_(error) {
  return error && error.message ? error.message : String(error);
}

/**
 * Run a change under the document lock and return { success: false, error } on failure.
 */
function runAction_(label, callback) {
  const lock = LockService.getDocumentLock();
  try {
    if (lock && !lock.tryLock(20000)) throw new Error('Another ProjectFlow change is being saved. Please try again in a moment.');
    const result = callback();
    SpreadsheetApp.flush();
    return result;
  } catch (error) {
    console.error(label, errorMessage_(error));
    return { success: false, error: errorMessage_(error) };
  } finally {
    if (lock) lock.releaseLock();
  }
}
