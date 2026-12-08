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
    .createAddonMenu('ProjectFlow')
    .addItem('Open Project Manager', 'openSidebar')
    .addSeparator()
    .addItem('Setup Project', 'setupProject')
    .addItem('Create Gantt Chart', 'generateGanttChart')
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
    'ProjectFlow helps you manage projects and tasks:\\n\\n' +
    '• Create and assign tasks\\n' +
    '• Set deadlines and track progress\\n' +
    '• Generate Gantt charts\\n' +
    '• Monitor team workload\\n' +
    '• Track project milestones\\n\\n' +
    'Use "Setup Project" to initialize your project workspace.',
    ui.ButtonSet.OK);
}

/**
 * Sets up the project management system
 */
function setupProject() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    setupTasksSheet(spreadsheet);
    setupTeamSheet(spreadsheet);
    setupMilestonesSheet(spreadsheet);
    setupProgressSheet(spreadsheet);

    SpreadsheetApp.getUi().alert('Setup Complete',
      'Project workspace ready! Start creating tasks and tracking progress.',
      SpreadsheetApp.getUi().ButtonSet.OK);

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

  // Add sample tasks
  const sampleTasks = [
    [
      'TSK001', 'Project Planning', 'Define project scope and objectives',
      'Project Manager', new Date('2024-01-01'), new Date('2024-01-05'),
      '=DAYS(F2,E2)+1', 'Completed', 'High', 100, '', new Date()
    ],
    [
      'TSK002', 'Requirements Gathering', 'Collect and document requirements',
      'Business Analyst', new Date('2024-01-06'), new Date('2024-01-15'),
      '=DAYS(F3,E3)+1', 'In Progress', 'High', 75, 'TSK001', new Date()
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

    const taskId = generateTaskId();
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
      taskData.dependencies || '',
      new Date()
    ];

    sheet.appendRow(taskRecord);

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
 * Generates Gantt chart data
 */
function generateGanttChart() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const tasksSheet = spreadsheet.getSheetByName('Tasks');

    if (!tasksSheet) {
      return { success: false, error: 'Tasks sheet not found' };
    }

    // Create or clear Gantt chart sheet
    let ganttSheet;
    try {
      ganttSheet = spreadsheet.getSheetByName('Gantt Chart');
      ganttSheet.clear();
    } catch (e) {
      ganttSheet = spreadsheet.insertSheet('Gantt Chart');
    }

    const data = tasksSheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: false, error: 'No tasks found to create Gantt chart' };
    }

    const tasks = data.slice(1).filter(row => row[0]);

    // Find date range
    let minDate = new Date();
    let maxDate = new Date();

    tasks.forEach(task => {
      const startDate = new Date(task[4]);
      const endDate = new Date(task[5]);

      if (startDate < minDate) minDate = startDate;
      if (endDate > maxDate) maxDate = endDate;
    });

    // Create headers
    const headers = ['Task Name', 'Start Date', 'End Date', 'Duration', 'Assignee', 'Status'];
    ganttSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    ganttSheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    ganttSheet.getRange(1, 1, 1, headers.length).setBackground('#4285f4');
    ganttSheet.getRange(1, 1, 1, headers.length).setFontColor('white');

    // Add task data
    const ganttData = tasks.map(task => [
      task[1], // Task Name
      task[4], // Start Date
      task[5], // End Date
      task[6], // Duration
      task[3], // Assignee
      task[7]  // Status
    ]);

    ganttSheet.getRange(2, 1, ganttData.length, headers.length).setValues(ganttData);

    // Format dates
    ganttSheet.getRange(2, 2, ganttData.length, 2).setNumberFormat('mm/dd/yyyy');

    ganttSheet.autoResizeColumns(1, headers.length);

    return { success: true, message: 'Gantt chart created successfully' };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Helper functions
 */
function generateTaskId() {
  return `TSK${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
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