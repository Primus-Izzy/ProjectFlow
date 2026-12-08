/**
 * ProjectFlow - Simple project planning and task management
 * Author: Isreal Oyarinde
 */

/**
 * Creates menu when add-on is installed
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * Creates custom menu in the spreadsheet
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
 * Opens the ProjectFlow sidebar
 */
function openSidebar() {
  const html = HtmlService.createTemplateFromFile('sidebar')
    .evaluate()
    .setTitle('ProjectFlow')
    .setWidth(400);

  SpreadsheetApp.getUi().showSidebar(html);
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
    'Use "Setup Project" to initialize your project workspace.',
    ui.ButtonSet.OK);
}

/**
 * Sets up the project management system
 */
function setupProject() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    const confirmation = confirmDestructiveSetup_(spreadsheet,
      ['Tasks', 'Team', 'Milestones']);
    if (!confirmation.proceed) {
      return { success: false, cancelled: true, error: confirmation.message, message: confirmation.message };
    }

    setupTasksSheet(spreadsheet);
    setupTeamSheet(spreadsheet);
    setupMilestonesSheet(spreadsheet);
    setupProgressSheet(spreadsheet);

    const ui = getUiSafe_();
    if (ui) {
      ui.alert('Setup Complete',
        'Project workspace ready! Start creating tasks and tracking progress.',
        ui.ButtonSet.OK);
    }

    return { success: true, message: 'Project system setup completed' };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Sets up tasks management sheet
 */
function setupTasksSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Tasks');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Tasks');
  }

  const headers = [
    'Task ID', 'Task Name', 'Description', 'Assignee', 'Start Date', 'End Date',
    'Duration (Days)', 'Status', 'Priority', 'Progress %', 'Dependencies', 'Created Date'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#34a853');
  sheet.getRange(1, 1, 1, headers.length).setFontColor('white');

  // Add sample tasks.
  // Progress is a FRACTION, not a percentage: the column is formatted 0%
  // below and updateProjectProgress stores progress / 100. Seeding whole
  // numbers here made a brand-new project open at 10000% and 7500%.
  const sampleTasks = [
    [
      'TSK001', 'Project Planning', 'Define project scope and objectives',
      'Project Manager', new Date('2024-01-01'), new Date('2024-01-05'),
      '=DAYS(F2,E2)+1', 'Completed', 'High', 1, '', new Date()
    ],
    [
      'TSK002', 'Requirements Gathering', 'Collect and document requirements',
      'Business Analyst', new Date('2024-01-06'), new Date('2024-01-15'),
      '=DAYS(F3,E3)+1', 'In Progress', 'High', 0.75, 'TSK001', new Date()
    ],
    [
      'TSK003', 'UI/UX Design', 'Create wireframes and mockups',
      'Designer', new Date('2024-01-16'), new Date('2024-01-30'),
      '=DAYS(F4,E4)+1', 'Not Started', 'Medium', 0, 'TSK002', new Date()
    ]
  ];

  sheet.getRange(2, 1, sampleTasks.length, headers.length).setValues(sampleTasks);

  // Format columns
  sheet.getRange(2, 5, 100, 2).setNumberFormat('mm/dd/yyyy'); // Date columns
  sheet.getRange(2, 10, 100, 1).setNumberFormat('0%'); // Progress column

  // Add data validation for Status
  const statusRange = sheet.getRange(2, 8, 100, 1);
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Not Started', 'In Progress', 'Completed', 'On Hold', 'Cancelled'])
    .build();
  statusRange.setDataValidation(statusRule);

  // Add data validation for Priority
  const priorityRange = sheet.getRange(2, 9, 100, 1);
  const priorityRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Low', 'Medium', 'High', 'Critical'])
    .build();
  priorityRange.setDataValidation(priorityRule);

  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up team members sheet
 */
function setupTeamSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Team');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Team');
  }

  const headers = [
    'Member ID', 'Name', 'Role', 'Email', 'Department', 'Active Tasks', 'Workload %'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#1976d2');
  sheet.getRange(1, 1, 1, headers.length).setFontColor('white');

  // Add sample team members
  const sampleTeam = [
    ['TM001', 'Project Manager', 'Project Manager', 'pm@company.com', 'PMO', 2, '=COUNTIFS(Tasks!D:D,B2,Tasks!H:H,"In Progress")/5'],
    ['TM002', 'Business Analyst', 'Business Analyst', 'ba@company.com', 'IT', 1, '=COUNTIFS(Tasks!D:D,B3,Tasks!H:H,"In Progress")/3'],
    ['TM003', 'Designer', 'UI/UX Designer', 'designer@company.com', 'Design', 1, '=COUNTIFS(Tasks!D:D,B4,Tasks!H:H,"In Progress")/2'],
    ['TM004', 'Developer', 'Software Developer', 'dev@company.com', 'Engineering', 0, '=COUNTIFS(Tasks!D:D,B5,Tasks!H:H,"In Progress")/4']
  ];

  sheet.getRange(2, 1, sampleTeam.length, headers.length).setValues(sampleTeam);

  // Format workload column
  sheet.getRange(2, 7, 100, 1).setNumberFormat('0%');

  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up milestones tracking sheet
 */
function setupMilestonesSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Milestones');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Milestones');
  }

  const headers = [
    'Milestone ID', 'Milestone Name', 'Description', 'Target Date', 'Status', 'Dependencies', 'Notes'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#ff9800');
  sheet.getRange(1, 1, 1, headers.length).setFontColor('white');

  // Add sample milestones
  const sampleMilestones = [
    ['MS001', 'Requirements Complete', 'All requirements documented and approved', new Date('2024-01-15'), 'In Progress', 'TSK002', ''],
    ['MS002', 'Design Phase Complete', 'UI/UX designs finalized', new Date('2024-01-30'), 'Not Started', 'TSK003', ''],
    ['MS003', 'Development Phase Complete', 'Core functionality implemented', new Date('2024-03-15'), 'Not Started', 'TSK004,TSK005', '']
  ];

  sheet.getRange(2, 1, sampleMilestones.length, headers.length).setValues(sampleMilestones);

  // Format date column
  sheet.getRange(2, 4, 100, 1).setNumberFormat('mm/dd/yyyy');

  // Add data validation for Status
  const statusRange = sheet.getRange(2, 5, 100, 1);
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Not Started', 'In Progress', 'Completed', 'At Risk'])
    .build();
  statusRange.setDataValidation(statusRule);

  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up progress dashboard sheet
 */
function setupProgressSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Project Dashboard');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Project Dashboard');
  }

  // Project Summary Section
  sheet.getRange(1, 1).setValue('Project Summary');
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(14);

  const summaryLabels = [
    'Total Tasks:',
    'Completed Tasks:',
    'In Progress Tasks:',
    'Overdue Tasks:',
    'Project Progress:',
    'Team Members:'
  ];

  const summaryFormulas = [
    '=COUNTA(Tasks!A:A)-1',
    '=COUNTIF(Tasks!H:H,"Completed")',
    '=COUNTIF(Tasks!H:H,"In Progress")',
    '=SUMPRODUCT((Tasks!F:F<TODAY())*(Tasks!H:H<>"Completed")*(Tasks!A:A<>""))',
    '=AVERAGE(Tasks!J:J)',
    '=COUNTA(Team!A:A)-1'
  ];

  sheet.getRange(2, 1, summaryLabels.length, 1).setValues(summaryLabels.map(label => [label]));
  sheet.getRange(2, 2, summaryFormulas.length, 1).setValues(summaryFormulas.map(formula => [formula]));

  // Format progress percentage
  sheet.getRange(6, 2).setNumberFormat('0%');

  // Task Status Distribution
  sheet.getRange(9, 1).setValue('Task Status Distribution');
  sheet.getRange(9, 1).setFontWeight('bold').setFontSize(14);

  const statusLabels = ['Not Started:', 'In Progress:', 'Completed:', 'On Hold:'];
  const statusFormulas = [
    '=COUNTIF(Tasks!H:H,"Not Started")',
    '=COUNTIF(Tasks!H:H,"In Progress")',
    '=COUNTIF(Tasks!H:H,"Completed")',
    '=COUNTIF(Tasks!H:H,"On Hold")'
  ];

  sheet.getRange(10, 1, statusLabels.length, 1).setValues(statusLabels.map(label => [label]));
  sheet.getRange(10, 2, statusFormulas.length, 1).setValues(statusFormulas.map(formula => [formula]));

  sheet.autoResizeColumns(1, 2);
}

/**
 * Creates a new task
 */
function createTask(taskData) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Tasks');

    if (!sheet) {
      return { success: false, error: 'Tasks sheet not found. Please setup project first.' };
    }

    // Dependencies are validated before the row is written: an ID that does not
    // exist is refused rather than stored and then quietly ignored by the
    // critical-path pass. A brand new task has no successors, so it cannot
    // close a loop; setTaskDependencies() is where cycles are checked.
    const requested = parseDependencyList_(taskData.dependencies || '');
    let dependencyLabel = '';
    if (requested.length) {
      const existing = readProjectTasks_();
      if (!existing.ok) return { success: false, error: existing.error };

      const known = {};
      existing.tasks.forEach(function(t) { known[t.id] = t; });

      const unknown = requested.filter(function(d) { return !known[d]; });
      if (unknown.length) {
        return { success: false, error: 'Unknown dependency task ID: ' + unknown.join(', ') };
      }
      dependencyLabel = requested.map(function(d) { return known[d].displayId; }).join(', ');
    }

    const taskId = generateTaskId(sheet);
    const duration = calculateDuration(taskData.startDate, taskData.endDate);

    const taskRecord = [
      taskId,
      taskData.taskName,
      taskData.description,
      taskData.assignee,
      new Date(taskData.startDate),
      new Date(taskData.endDate),
      duration,
      taskData.status || 'Not Started',
      taskData.priority || 'Medium',
      taskData.progress || 0,
      dependencyLabel,
      new Date()
    ];

    sheet.appendRow(sanitizeRowValues_(taskRecord));

    return { success: true, taskId: taskId, message: `Task "${taskData.taskName}" created successfully` };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets all tasks
 */
function getTasks() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Tasks');

    if (!sheet) {
      return { success: false, error: 'Tasks sheet not found' };
    }

    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, tasks: [] };
    }

    const headers = data[0];
    const tasks = data.slice(1)
      .filter(row => row[0])
      .map(row => {
        const task = {};
        headers.forEach((header, index) => {
          task[header] = row[index];
        });
        return task;
      });

    return { success: true, tasks: tasks };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Updates task progress
 */
function updateTaskProgress(taskId, progress, status) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Tasks');

    const data = sheet.getDataRange().getValues();
    const headers = data[0];

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === taskId) {
        const progressColIndex = headers.indexOf('Progress %') + 1;
        const statusColIndex = headers.indexOf('Status') + 1;

        sheet.getRange(i + 1, progressColIndex).setValue(progress / 100);
        if (status) {
          sheet.getRange(i + 1, statusColIndex).setValue(status);
        }
        break;
      }
    }

    return { success: true, message: 'Task progress updated successfully' };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets team members
 */
function getTeamMembers() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Team');

    if (!sheet) {
      return { success: false, error: 'Team sheet not found' };
    }

    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, members: [] };
    }

    const headers = data[0];
    const members = data.slice(1)
      .filter(row => row[0])
      .map(row => {
        const member = {};
        headers.forEach((header, index) => {
          member[header] = row[index];
        });
        return member;
      });

    return { success: true, members: members };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets project summary statistics
 */
function getProjectSummary() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const tasksSheet = spreadsheet.getSheetByName('Tasks');

    if (!tasksSheet) {
      return { success: false, error: 'Tasks sheet not found' };
    }

    const data = tasksSheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, summary: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, overdueTasks: 0, averageProgress: 0 } };
    }

    const tasks = data.slice(1).filter(row => row[0]);
    const today = new Date();

    let completedTasks = 0;
    let inProgressTasks = 0;
    let overdueTasks = 0;
    let totalProgress = 0;

    tasks.forEach(task => {
      const status = task[7];
      const endDate = new Date(task[5]);
      const progress = task[9] || 0;

      if (status === 'Completed') {
        completedTasks++;
      } else if (status === 'In Progress') {
        inProgressTasks++;
      }

      if (endDate < today && status !== 'Completed') {
        overdueTasks++;
      }

      totalProgress += parseFloat(progress) || 0;
    });

    const averageProgress = tasks.length > 0 ? (totalProgress / tasks.length) * 100 : 0;

    return {
      success: true,
      summary: {
        totalTasks: tasks.length,
        completedTasks: completedTasks,
        inProgressTasks: inProgressTasks,
        overdueTasks: overdueTasks,
        averageProgress: averageProgress
      }
    };

  } catch (error) {
    return { success: false, error: error.toString() };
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
 * Coerces a sheet value to a Date, or null when it is not a usable date.
 * @param {*} value - Raw cell value
 * @return {Date|null}
 */
function toDate_(value) {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Whole days from start to end counting both endpoints, so a task that starts
 * and ends on the same day lasts one day.
 * @param {Date} start
 * @param {Date} end
 * @return {number}
 */
function inclusiveDays_(start, end) {
  return Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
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

/**
 * Reads the whole Tasks sheet in one call and returns it as task objects plus
 * the column positions a writer needs.
 * @return {Object} { ok, error, sheet, columns, tasks }
 */
function readProjectTasks_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Tasks');
  if (!sheet) {
    return { ok: false, error: 'Tasks sheet not found. Please run Setup Project first.' };
  }

  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 1 || lastColumn < 1) {
    return { ok: true, sheet: sheet, columns: {}, tasks: [] };
  }

  // One read for the entire table.
  const values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
  const headers = values[0].map(function(h) { return String(h).trim(); });
  const at = function(name) { return headers.indexOf(name); };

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
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const rawId = String(row[columns.id] === undefined ? '' : row[columns.id]).trim();
    if (!rawId) continue;

    const start = columns.start === -1 ? null : toDate_(row[columns.start]);
    const end = columns.end === -1 ? null : toDate_(row[columns.end]);

    // Duration comes from the dates when both are present. The Duration column
    // holds a formula, which reads back as text, so it is only a fallback.
    let duration = (start && end) ? inclusiveDays_(start, end) : 0;
    if (duration <= 0 && columns.duration !== -1) {
      const stated = Number(row[columns.duration]);
      duration = (isNaN(stated) || stated <= 0) ? 0 : Math.round(stated);
    }
    const durationKnown = duration > 0;
    if (!durationKnown) duration = 1;

    tasks.push({
      rowNumber: i + 1,
      id: rawId.toUpperCase(),
      displayId: rawId,
      name: columns.name === -1 ? rawId : String(row[columns.name] || ''),
      assignee: columns.assignee === -1 ? '' : String(row[columns.assignee] || ''),
      status: columns.status === -1 ? '' : String(row[columns.status] || ''),
      priority: columns.priority === -1 ? '' : String(row[columns.priority] || ''),
      progress: columns.progress === -1 ? 0 : (Number(row[columns.progress]) || 0),
      start: start,
      end: end,
      duration: duration,
      durationKnown: durationKnown,
      dependencies: columns.dependencies === -1 ? [] : parseDependencyList_(row[columns.dependencies])
    });
  }

  return { ok: true, sheet: sheet, columns: columns, tasks: tasks };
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
 *
 * @param {Array<Object>} tasks - Tasks from readProjectTasks_()
 * @return {Object} schedule, issues and the critical path
 */
function computeCriticalPath_(tasks) {
  const byId = {};
  tasks.forEach(function(t) { byId[t.id] = t; });

  const missingDependencies = [];
  const selfReferences = [];
  const predecessors = {};
  const successors = {};
  const indegree = {};

  tasks.forEach(function(t) {
    predecessors[t.id] = [];
    successors[t.id] = [];
    indegree[t.id] = 0;
  });

  tasks.forEach(function(t) {
    t.dependencies.forEach(function(dep) {
      if (dep === t.id) {
        selfReferences.push(t.displayId);
        return;
      }
      if (!byId[dep]) {
        missingDependencies.push({ taskId: t.displayId, taskName: t.name, missingId: dep });
        return;
      }
      if (predecessors[t.id].indexOf(dep) !== -1) return;
      predecessors[t.id].push(dep);
      successors[dep].push(t.id);
      indegree[t.id]++;
    });
  });

  // Kahn topological sort. Anything left unvisited sits on a cycle.
  const queue = [];
  tasks.forEach(function(t) { if (indegree[t.id] === 0) queue.push(t.id); });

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

  const cycleMembers = tasks
    .filter(function(t) { return !visited[t.id]; })
    .map(function(t) { return t.displayId; });

  if (cycleMembers.length) {
    return {
      hasCycle: true,
      cycleMembers: cycleMembers,
      missingDependencies: missingDependencies,
      selfReferences: selfReferences,
      scheduleViolations: [],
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
  tasks.forEach(function(t) {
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
    nodes: nodes,
    projectDuration: projectDuration,
    criticalPath: nodes.filter(function(n) { return n.critical; })
  };
}

/**
 * Workload per assignee, counted from the task rows themselves.
 * @param {Array<Object>} tasks - Tasks from readProjectTasks_()
 * @return {Array<Object>} One row per assignee, busiest first
 */
function workloadByAssignee_(tasks) {
  const byPerson = {};
  const today = new Date();

  tasks.forEach(function(t) {
    const who = t.assignee ? t.assignee : 'Unassigned';
    if (!byPerson[who]) {
      byPerson[who] = { assignee: who, totalTasks: 0, openTasks: 0, completedTasks: 0, overdueTasks: 0, openDays: 0 };
    }
    const entry = byPerson[who];
    entry.totalTasks++;
    if (t.status === 'Completed') {
      entry.completedTasks++;
    } else {
      entry.openTasks++;
      if (t.durationKnown) entry.openDays += t.duration;
      if (t.end && t.end.getTime() < today.getTime()) entry.overdueTasks++;
    }
  });

  return Object.keys(byPerson)
    .map(function(k) { return byPerson[k]; })
    .sort(function(a, b) { return b.openDays - a.openDays || b.openTasks - a.openTasks; });
}

/**
 * Everything the sidebar's Plan tab needs, from a single read of the sheet:
 * the critical path, the slack on every task, the dependency problems found,
 * and workload per assignee.
 * @return {Object} Result object
 */
function getProjectPlan() {
  try {
    const read = readProjectTasks_();
    if (!read.ok) {
      return { success: false, error: read.error };
    }
    if (!read.tasks.length) {
      return {
        success: true,
        taskCount: 0,
        projectDuration: 0,
        hasCycle: false,
        cycleMembers: [],
        missingDependencies: [],
        selfReferences: [],
        scheduleViolations: [],
        nodes: [],
        criticalPath: [],
        workload: []
      };
    }

    const plan = computeCriticalPath_(read.tasks);

    return {
      success: true,
      taskCount: read.tasks.length,
      projectDuration: plan.projectDuration,
      hasCycle: plan.hasCycle,
      cycleMembers: plan.cycleMembers,
      missingDependencies: plan.missingDependencies,
      selfReferences: plan.selfReferences,
      scheduleViolations: plan.scheduleViolations,
      nodes: plan.nodes,
      criticalPath: plan.criticalPath,
      workload: workloadByAssignee_(read.tasks)
    };
  } catch (error) {
    return { success: false, error: error.toString() };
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
  try {
    const read = readProjectTasks_();
    if (!read.ok) return { success: false, error: read.error };
    if (read.columns.dependencies === -1) {
      return { success: false, error: 'The Tasks sheet has no "Dependencies" column. Please run Setup Project.' };
    }

    const wanted = Array.isArray(dependencyIds)
      ? dependencyIds.map(function(d) { return String(d).trim().toUpperCase(); }).filter(function(d) { return d; })
      : parseDependencyList_(dependencyIds);

    const target = read.tasks.filter(function(t) { return t.id === String(taskId).trim().toUpperCase(); })[0];
    if (!target) return { success: false, error: 'Task ' + taskId + ' was not found.' };

    const known = {};
    read.tasks.forEach(function(t) { known[t.id] = t; });

    const unknown = wanted.filter(function(d) { return !known[d]; });
    if (unknown.length) {
      return { success: false, error: 'Unknown task ID: ' + unknown.join(', ') };
    }
    if (wanted.indexOf(target.id) !== -1) {
      return { success: false, error: 'A task cannot depend on itself.' };
    }

    // Try the change on a copy first, so an edit that would create a cycle is
    // rejected before anything is written.
    const trial = read.tasks.map(function(t) {
      if (t.id !== target.id) return t;
      const clone = {};
      Object.keys(t).forEach(function(k) { clone[k] = t[k]; });
      clone.dependencies = wanted;
      return clone;
    });
    const check = computeCriticalPath_(trial);
    if (check.hasCycle) {
      return { success: false, error: 'That would create a circular dependency involving: ' + check.cycleMembers.join(', ') };
    }

    const label = wanted.map(function(d) { return known[d].displayId; }).join(', ');
    read.sheet.getRange(target.rowNumber, read.columns.dependencies + 1).setValue(label);

    return {
      success: true,
      message: label
        ? 'Task ' + target.displayId + ' now waits on ' + label + '.'
        : 'Task ' + target.displayId + ' no longer waits on anything.'
    };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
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
 * chart's background colour, so only the second series — the task duration —
 * is visible. That is what makes the bars start at the right place, which a
 * formatted table cannot do.
 *
 * @return {Object} Result object
 */
function generateGanttChart() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const read = readProjectTasks_();
    if (!read.ok) return { success: false, error: read.error };

    const dated = read.tasks.filter(function(t) { return t.start && t.end; });
    if (!dated.length) {
      return { success: false, error: 'No task has both a start and an end date, so there is nothing to plot.' };
    }

    const guard = confirmGeneratedSheetRebuild_(spreadsheet, GANTT_SHEET_NAME, GANTT_SHEET_MARKER);
    if (!guard.proceed) {
      return { success: false, cancelled: true, error: guard.message, message: guard.message };
    }

    dated.sort(function(a, b) { return a.start.getTime() - b.start.getTime(); });

    let projectStart = dated[0].start;
    dated.forEach(function(t) { if (t.start.getTime() < projectStart.getTime()) projectStart = t.start; });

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

    const headers = ['Task', 'Offset (days)', 'Duration (days)', 'Start Date', 'End Date', 'Assignee', 'Status', 'On Critical Path'];
    const rows = dated.map(function(t) {
      return [
        t.name || t.displayId,
        Math.floor((t.start.getTime() - projectStart.getTime()) / 86400000),
        inclusiveDays_(t.start, t.end),
        t.start,
        t.end,
        t.assignee,
        t.status,
        criticalIds[t.displayId] ? 'Yes' : 'No'
      ];
    });

    // Three writes total: the marker, the header row, the data block.
    ganttSheet.getRange(1, 1).setValue(GANTT_SHEET_MARKER);
    ganttSheet.getRange(1, 1).setFontWeight('bold').setFontSize(12);
    ganttSheet.getRange(2, 1, 1, headers.length).setValues([headers]);
    ganttSheet.getRange(2, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#4285f4')
      .setFontColor('white');
    ganttSheet.getRange(3, 1, rows.length, headers.length).setValues(rows);
    ganttSheet.getRange(3, 4, rows.length, 2).setNumberFormat('yyyy-mm-dd');
    ganttSheet.setFrozenRows(2);

    const chart = ganttSheet.newChart()
      .setChartType(Charts.ChartType.BAR)
      .addRange(ganttSheet.getRange(2, 1, rows.length + 1, 3))
      .setPosition(2, headers.length + 2, 0, 0)
      .setOption('title', 'Gantt — days from ' + formatPlanDate_(projectStart))
      .setOption('isStacked', true)
      .setOption('legend', { position: 'none' })
      .setOption('width', 720)
      .setOption('height', Math.max(240, 28 * rows.length + 90))
      .setOption('hAxis', { title: 'Days from project start' })
      .setOption('series', {
        0: { color: '#ffffff' },
        1: { color: '#34a853' }
      })
      .build();
    ganttSheet.insertChart(chart);

    ganttSheet.autoResizeColumns(1, headers.length);

    return {
      success: true,
      message: 'Gantt chart drawn for ' + rows.length + ' task' + (rows.length === 1 ? '' : 's') +
        ' on the "' + GANTT_SHEET_NAME + '" sheet.',
      taskCount: rows.length,
      skipped: read.tasks.length - dated.length
    };

  } catch (error) {
    return { success: false, error: error.toString() };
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
    if (!read.ok) return { success: false, error: read.error };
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

    const notes = [];
    if (plan.missingDependencies.length) {
      notes.push(plan.missingDependencies.length + ' dependency reference(s) name a task that does not exist');
    }
    if (plan.scheduleViolations.length) {
      notes.push(plan.scheduleViolations.length + ' task(s) are planned to start before a task they wait on finishes');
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
    return { success: false, error: error.toString() };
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
 * Guards setup routines that rebuild sheets from scratch.
 * Returns { proceed: boolean, message: string }. Setup is silent on first
 * run (nothing to lose). When sheets already hold data the user must
 * confirm; without a UI context we never destroy data.
 */
function confirmDestructiveSetup_(spreadsheet, sheetNames) {
  const populated = [];

  sheetNames.forEach(function(name) {
    const sheet = spreadsheet.getSheetByName(name);
    if (!sheet) return;
    const rows = sheet.getLastRow() - 1;
    if (rows > 0) {
      populated.push('• ' + name + ' — ' + rows + ' row' + (rows === 1 ? '' : 's'));
    }
  });

  if (populated.length === 0) {
    return { proceed: true, message: '' };
  }

  const ui = getUiSafe_();
  if (!ui) {
    return {
      proceed: false,
      message: 'Setup aborted: existing data was found and there is no UI ' +
        'available to confirm erasing it. Run Setup from the ProjectFlow menu.'
    };
  }

  const response = ui.alert('Existing data will be erased',
    'Setup rebuilds these sheets from scratch. The following data will be ' +
    'permanently erased and replaced with sample rows:\n\n' +
    populated.join('\n') +
    '\n\nThis cannot be undone. Continue?',
    ui.ButtonSet.YES_NO);

  if (response !== ui.Button.YES) {
    return { proceed: false, message: 'Setup cancelled. No data was changed.' };
  }

  return { proceed: true, message: '' };
}

/**
 * Returns the next sequential task ID.
 * Takes the highest suffix already present in the ID column and the highest
 * ever issued (persisted in document properties), then adds one — so an ID
 * is never reused, even after rows are deleted.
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

function calculateDuration(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end - start);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays;
}

/**
 * Menu action handlers
 */
function updateProjectProgress() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('Update Progress',
    'Use the ProjectFlow sidebar to update task progress and status.',
    ui.ButtonSet.OK);
}

/**
 * Helper function to include HTML files
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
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
