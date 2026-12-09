# Publishing ProjectFlow on the Google Workspace Marketplace

This guide takes ProjectFlow from this repository to a public listing on the
[Google Workspace Marketplace](https://workspace.google.com/marketplace). Steps 1 to 3 are done once
per Google account; the rest once per add-on. Google's reference:
[Publish an add-on](https://developers.google.com/workspace/add-ons/how-tos/publish-add-on-overview),
[Configure the Marketplace SDK](https://developers.google.com/workspace/marketplace/enable-configure-sdk),
[Create a store listing](https://developers.google.com/workspace/marketplace/create-listing).

**OAuth verification needed:** yes, sensitive-scope verification (free; Google asks for a demo video and it typically takes up to about 10 days).
Check the classification Google shows for each scope on the consent screen's Data Access page; it is authoritative.

## 1. Prepare your computer (once)

1. Install [Node.js](https://nodejs.org) 22 or later and [Git](https://git-scm.com).
2. Turn on the Apps Script API for your Google account: <https://script.google.com/home/usersettings>.
3. In this folder: `npm install`, then `npm run deploy -- login` (opens a browser to sign in).

## 2. Website and domain (once for all add-ons)

The listing needs a homepage, privacy policy, terms of service and support URL. They are already
written for ProjectFlow and served by GitHub Pages:

| Page | URL |
|---|---|
| Homepage | https://primus-izzy.github.io/ProjectFlow/ |
| Privacy policy | https://primus-izzy.github.io/ProjectFlow/privacy.html |
| Terms of service | https://primus-izzy.github.io/ProjectFlow/terms.html |
| Support | https://github.com/Primus-Izzy/ProjectFlow/issues |

They are published from the `Primus-Izzy.github.io` repository (Settings > Pages > Deploy from
branch `main`, folder `/`). For the OAuth consent screen, Google must see that you own the domain:
in [Google Search Console](https://search.google.com/search-console) add the URL-prefix property
`https://primus-izzy.github.io/`, choose *HTML file* verification, and put the downloaded file in `publish/site-extra/` of
the GSheet-Addons repository (the website is rebuilt from that repository each time it is published,
so a file committed straight to `Primus-Izzy.github.io` would be removed). Once the website has been
published again with the file, press Verify. One verification covers all add-ons.

## 3. Create the Apps Script project

```bash
npm run deploy -- setup
npm run deploy -- push
```

`setup` creates a standalone Apps Script project called "ProjectFlow" and writes `.clasp.json`
(keep it; it is ignored by git). To try the add-on before publishing: `npm run deploy -- open`, then
in the Apps Script editor **Deploy > Test deployments > Install**, open any spreadsheet and use
**Extensions > ProjectFlow**.

## 4. Google Cloud project

1. In the [Google Cloud console](https://console.cloud.google.com/projectcreate) create a project
   named `projectflow`. Note its **project number** (Dashboard).
   Publishing needs this *standard* project; the default one Apps Script creates cannot be used.
2. In the Apps Script editor: **Project Settings > Google Cloud Platform (GCP) Project > Change
   project**, paste the project number, and confirm.

## 5. OAuth consent screen (Google Auth Platform)

In the Cloud console open **Google Auth Platform** (formerly *OAuth consent screen*):

- **Branding**: App name `ProjectFlow` (50 characters max, must not contain "Google"); user support
  email; app logo `docs/assets/logo-120.png`; app homepage, privacy policy and terms links from the
  table above; authorized domain `primus-izzy.github.io`; developer contact email.
- **Audience**: User type **External**, then **Publish app** so the status is *In production* (an app
  left in *Testing* or set to *Internal* is a common rejection reason).
- **Data access**: add exactly these scopes (the same list as `src/appsscript.json`):

| Scope | What users see | Justification to paste |
|---|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | View and manage the spreadsheet you use the add-on in | Creates and updates the project sheets (tasks, team, milestones, dashboard, Gantt chart and critical path report) in the spreadsheet where the add-on is used. No other files are accessed. |
| `https://www.googleapis.com/auth/script.container.ui` | Display and run third-party web content in prompts and sidebars inside Google applications | Shows the ProjectFlow menu, sidebar and messages inside Google Sheets. |

- **Verification**: submit the app for verification. Record a short screen video (unlisted YouTube
  link) that shows installing ProjectFlow, the consent screen with the scopes above, and each feature
  that uses them.
  You can configure the Marketplace listing while verification is pending, but cannot publish until
  it is approved.

## 6. Google Workspace Marketplace SDK

1. **APIs & Services > Library**: enable **Google Workspace Marketplace SDK**.
2. Create a version to publish:
   ```bash
   npm run deploy -- release "ProjectFlow 1.1.0"
   ```
   It prints the **Script ID** and **version number**.
3. Marketplace SDK > **App Configuration**:
   - App visibility: **Public**. This choice is permanent.
   - Installation settings: Individual + Admin install.
   - App integration: **Google Workspace add-on > Editor add-on > Sheets add-on**: enter the Script
     ID and the version number.
   - OAuth scopes: the same scopes as in step 5.
   - Developer information: name, website `https://primus-izzy.github.io/ProjectFlow/`, email.
4. Marketplace SDK > **Store Listing**:

| Field | Value |
|---|---|
| App name | ProjectFlow |
| Short description (200 characters max) | Project planning in your spreadsheet: tasks with dates and dependencies, the critical path, a Gantt chart, progress tracking, team workload, milestones and a live dashboard. |
| Detailed description | the `description` text in `marketplace.json` (copy below) |
| Category | Task management |
| Application icon 128x128 | `docs/assets/icon-128.png` |
| Application icon 32x32 | `docs/assets/icon-32.png` |
| Card banner 220x140 | `docs/assets/banner-220x140.png` |
| Screenshots (1280x800) | `docs/assets/screenshot-1.png`; add real screenshots from your own spreadsheets too |
| Terms of service URL | https://primus-izzy.github.io/ProjectFlow/terms.html |
| Privacy policy URL | https://primus-izzy.github.io/ProjectFlow/privacy.html |
| Support URL | https://github.com/Primus-Izzy/ProjectFlow/issues |

Detailed description to paste:

```text
ProjectFlow turns a Google Sheets spreadsheet into a simple project planner. One click sets up sheets for tasks, team members, milestones and a dashboard, with drop-down lists, date formats and a few clearly marked example rows. Existing sheets are never overwritten, and running setup again changes nothing.

Create tasks from the sidebar with dates, an assignee, a priority and the tasks they wait on, or type them straight into the sheet. Update progress with a slider and change statuses from the task list; finishing a task, putting it on hold or cancelling it is reflected everywhere. Task IDs are never reused, even after rows are deleted.

The Plan tab works out the critical path: how many days the project takes when every task starts as soon as what it waits on is finished, which tasks have no slack and how much slack the others have. It lists dependency problems such as loops, unknown task IDs and tasks planned to start before what they wait on finishes, and lets you edit each task's dependencies while refusing loops. A Critical Path Report writes the whole analysis to its own sheet.

Create Gantt Chart draws a stacked bar chart of your tasks on its own sheet, with the critical path in red. The dashboard shows completed, in-progress and overdue tasks, average progress, what is due in the next seven days and how your milestones are doing, and the team view shows each person's open and overdue tasks against the capacity you set.

Everything stays in your spreadsheet: ProjectFlow only accesses the file you use it in and sends nothing outside your Google account.

Features:
- One-click setup of task, team, milestone and dashboard sheets that never overwrites existing data
- Create tasks with dates, assignee, priority and dependencies; IDs are never reused
- Progress slider and status menu for every task, with consistent status rules
- Critical path with project length, zero-slack tasks and the slack of every other task
- Dependency editor that refuses loops, and a list of dependency problems
- Gantt chart drawn as a stacked bar chart, with the critical path in red
- Critical Path Report sheet with earliest and latest start and finish for every task
- Dashboard with completed, in-progress and overdue tasks, average progress and tasks due this week
- Milestones with days left and overdue warnings
- Team workload against each person's capacity, and workload by assignee
- Task filters by status and person
- All data stays in the spreadsheet's own sheets

How to use:
1. Open Extensions > ProjectFlow > Setup Project to create the project sheets.
2. Open Extensions > ProjectFlow > Open Project Manager.
3. Add tasks in the Create tab (or type them into the Tasks sheet), with the IDs of the tasks they wait on.
4. Update progress and status in the Tasks tab, or use Extensions > ProjectFlow > Update Progress.
5. Open the Plan tab to see the critical path and dependency problems, and edit dependencies there.
6. Add your team in the Team tab and set each person's capacity.
7. Use Create Gantt Chart or Critical Path Report to write the chart or the analysis to its own sheet.

ProjectFlow is free and open source: https://github.com/Primus-Izzy/ProjectFlow
```

5. Press **Publish**. Google reviews the listing (and the OAuth verification if needed) and emails
   you the result.

## 7. Releasing updates

```bash
npm test && npm run test:ui
npm run deploy -- release "What changed"
```

Then change the version number on the Marketplace SDK **App Configuration** page and save. Do not
create a new *deployment* for updates; editor add-ons are published by version number.
