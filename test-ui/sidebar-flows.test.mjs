// Browser test of the ProjectFlow sidebar with real project data: setup, task progress and status,
// creating tasks, adding team members, the Plan tab (critical path, dependency editor, Gantt chart
// and critical path report) and the dashboard. The generic ui.test.mjs only sees a spreadsheet
// without project sheets.
//
// Requires Playwright with Chromium: npx playwright install chromium
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createAddonRuntime } from '../tools/gas-mock/index.mjs';
import { loadPlaywright } from '../tools/ui-harness.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const pw = loadPlaywright();

async function openUi(browser, rt, ui) {
  const page = await browser.newPage({ viewport: { width: 300, height: 1200 } });
  const errors = [];
  page.on('pageerror', e => errors.push(`page error: ${e.message}`));
  page.on('console', m => m.type() === 'error' && errors.push(`console.error: ${m.text()}`));
  page.on('dialog', d => {
    errors.push(`browser dialog: ${d.message()}`);
    d.accept();
  });
  let inflight = 0;
  await page.exposeBinding('__gasCall', async (_source, name, argsJson) => {
    inflight++;
    try {
      const value = rt.callFromClient(name, ...JSON.parse(argsJson));
      for (const p of rt.state.clientProblems.splice(0)) errors.push(`unsendable: ${p.problems.join('; ')}`);
      return JSON.stringify({ ok: true, value: value === undefined ? null : value });
    } catch (e) {
      errors.push(`server: ${name}: ${e.message}`);
      return JSON.stringify({ ok: false, error: e.message });
    } finally {
      inflight--;
    }
  });
  const names = JSON.stringify(rt.functionNames().filter(n => !n.endsWith('_')));
  const bridge = `<script>(function () {
    function runner(onOk, onFail) {
      var r = { withSuccessHandler: function (f) { return runner(f, onFail); }, withFailureHandler: function (f) { return runner(onOk, f); } };
      ${names}.forEach(function (n) {
        r[n] = function () {
          window.__gasCall(n, JSON.stringify([].slice.call(arguments))).then(function (raw) {
            var res = JSON.parse(raw);
            setTimeout(function () { if (res.ok) { if (onOk) onOk(res.value); } else if (onFail) { onFail(new Error(res.error)); } }, 0);
          });
        };
      });
      return r;
    }
    window.google = { script: { run: runner(null, null), host: { close: function () {} } } };
  })();</script>`;
  await page.setContent(ui.html.replace(/<head[^>]*>/i, m => m + bridge), { waitUntil: 'load' });
  const settle = async () => {
    await page.waitForTimeout(150);
    for (let i = 0; i < 100 && inflight > 0; i++) await page.waitForTimeout(50);
    await page.waitForTimeout(200);
  };
  await settle();
  return { page, errors, settle };
}

test('the sidebar sets up a project, updates tasks, adds people, plans and draws the Gantt chart', { skip: !pw && 'playwright is not installed', timeout: 120000 }, async () => {
  const rt = createAddonRuntime(SRC);
  rt.call('openSidebar');
  const browser = await pw.chromium.launch();
  try {
    const { page, errors, settle } = await openUi(browser, rt, rt.lastUi());
    const message = () => page.textContent('#message');
    const taskRow = id => rt.values('Tasks').find(row => row[0] === id);
    assert.equal(await page.isVisible('#setupPrompt'), true, 'a fresh spreadsheet asks for setup');
    const tabWidths = await page.$$eval('.tab', tabs => tabs.map(t => [t.textContent, t.scrollWidth <= t.clientWidth]));
    assert.ok(tabWidths.every(([, fits]) => fits), `every tab label fits in 300 pixels: ${JSON.stringify(tabWidths)}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 300), true, 'no horizontal scrolling');

    await page.click('#setupButton');
    await settle();
    assert.match(await message(), /Created Tasks, Team, Milestones, Project Dashboard/);
    assert.equal(await page.textContent('#totalTasks'), '3');
    assert.match(await page.textContent('#milestonesContainer'), /Example: Requirements signed off/);

    await page.click('.tab[data-tab="tasks"]');
    assert.equal(await page.locator('.task-item').count(), 2, 'open tasks by default (the completed example is hidden)');
    await page.selectOption('#statusFilter', 'all');
    assert.equal(await page.locator('.task-item').count(), 3);
    assert.match(await page.textContent('#tasksContainer'), /Waiting for TSK002/);
    assert.deepEqual(await page.$$eval('select[data-task-id="TSK003"] option', o => o.map(x => x.value)), ['Not Started', 'In Progress', 'Completed', 'On Hold', 'Cancelled']);

    await page.locator('input[type="range"][data-task-id="TSK003"]').fill('40');
    await page.locator('input[type="range"][data-task-id="TSK003"]').dispatchEvent('change');
    await settle();
    assert.match(await message(), /TSK003 is in progress \(40%\)/);
    assert.deepEqual([taskRow('TSK003')[7], taskRow('TSK003')[9]], ['In Progress', 0.4]);

    await page.selectOption('select[data-task-id="TSK002"]', 'Completed');
    await settle();
    assert.deepEqual([taskRow('TSK002')[7], taskRow('TSK002')[9]], ['Completed', 1]);

    await page.click('.tab[data-tab="team"]');
    await page.fill('#memberName', 'Jo <b>Lee</b>');
    await page.fill('#memberCapacity', '2');
    await page.click('#memberButton');
    await settle();
    assert.match(await message(), /Added Jo <b>Lee<\/b> to the team/);
    assert.equal(await page.locator('.member-name b').count(), 0, 'names are escaped');

    await page.click('.tab[data-tab="create"]');
    assert.match(await page.inputValue('#startDate'), /^\d{4}-\d{2}-\d{2}$/, 'dates default to today in the spreadsheet time zone');
    await page.fill('#taskName', 'Write report');
    await page.selectOption('#assignee', 'Jo <b>Lee</b>');
    await page.fill('#dependencies', 'TSK003');
    await page.click('#createButton');
    await settle();
    assert.match(await message(), /Task TSK004 "Write report" created/);
    assert.deepEqual([taskRow('TSK004')[3], taskRow('TSK004')[10]], ['Jo <b>Lee</b>', 'TSK003']);

    await page.click('.tab[data-tab="team"]');
    assert.match(await page.textContent('#teamContainer'), /Workload 50%/);

    // Plan tab: critical path, dependency editor, Gantt chart and report
    await page.click('.tab[data-tab="plan"]');
    await settle();
    assert.match(await page.textContent('#criticalPathContainer'), /tasks have zero slack/);
    assert.equal(await page.locator('#criticalPathContainer .plan-row.critical').count() > 0, true);
    assert.match(await page.textContent('#workloadContainer'), /Jo <b>Lee<\/b>/);

    await page.selectOption('#depTaskSelect', 'TSK004');
    assert.deepEqual(await page.$$eval('#depChoices input:checked', boxes => boxes.map(b => b.value)), ['TSK003']);
    await page.check('#depChoices input[value="TSK001"]');
    await page.click('#saveDepsButton');
    await settle();
    assert.match(await page.textContent('#depResult'), /Task TSK004 now waits on TSK001, TSK003\./);
    assert.equal(taskRow('TSK004')[10], 'TSK001, TSK003');

    await page.selectOption('#depTaskSelect', 'TSK001');
    await page.check('#depChoices input[value="TSK004"]');
    await page.click('#saveDepsButton');
    await settle();
    assert.match(await page.textContent('#depResult'), /circular dependency involving: TSK001, TSK002, TSK003, TSK004$/);
    assert.equal(taskRow('TSK001')[10], '', 'a loop is refused before anything is written');

    await page.click('#drawGanttButton');
    await settle();
    assert.match(await page.textContent('#planActionResult'), /Gantt chart drawn for 4 tasks on the "Gantt Chart" sheet/);
    assert.equal(rt.sheet('Gantt Chart').getCharts().length, 1);
    await page.click('#criticalReportButton');
    await settle();
    assert.match(await page.textContent('#planActionResult'), /Critical path written to "Critical Path"/);

    // A loop typed into the sheet blocks the plan but can be fixed from the editor.
    rt.edit('Tasks!K2', 'TSK004');
    await page.click('#plan-tab button:text-is("Refresh")');
    await settle();
    assert.match(await page.textContent('#criticalPathContainer'), /wait on each other in a circle, so no schedule exists: TSK001, TSK002, TSK003, TSK004\./);
    await page.selectOption('#depTaskSelect', 'TSK001');
    await page.uncheck('#depChoices input[value="TSK004"]');
    await page.click('#saveDepsButton');
    await settle();
    assert.match(await page.textContent('#depResult'), /Task TSK001 no longer waits on anything/);
    assert.match(await page.textContent('#criticalPathContainer'), /tasks have zero slack/);

    await page.click('.tab[data-tab="dashboard"]');
    await page.click('#ganttButton');
    await settle();
    assert.match(await message(), /Gantt chart drawn for 4 tasks/);

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('Update Progress opens the Tasks tab, and the Plan tab can be opened first', { skip: !pw && 'playwright is not installed', timeout: 60000 }, async () => {
  const rt = createAddonRuntime(SRC);
  rt.call('setupProject');
  rt.call('updateProjectProgress');
  const browser = await pw.chromium.launch();
  try {
    const { page, errors } = await openUi(browser, rt, rt.lastUi());
    assert.equal(await page.isVisible('#tasks-tab'), true);
    assert.equal(await page.isVisible('#dashboard-tab'), false);
    assert.equal(await page.locator('.task-item').count(), 2);

    rt.call('openSidebar', 'plan');
    const plan = await openUi(browser, rt, rt.lastUi());
    assert.equal(await plan.page.isVisible('#plan-tab'), true);
    assert.match(await plan.page.textContent('#criticalPathContainer'), /3 of 3 tasks have zero slack/);
    assert.deepEqual([...errors, ...plan.errors], []);
  } finally {
    await browser.close();
  }
});
