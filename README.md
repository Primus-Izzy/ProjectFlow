# ProjectFlow

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy)

## 1. Summary

ProjectFlow is a Google Sheets add-on designed for simple project planning and task management. It allows users to define tasks, assign them to team members, set deadlines, and visualize project timelines using a basic Gantt chart. This tool is ideal for small teams or individuals who need a straightforward way to manage projects without complex project management software.

## 2. Core Features

*   **Task Management:**
    *   Create and manage tasks with details like task name, description, assignee, start date, end date, and status.
*   **Dependencies:**
    *   Each task lists the task IDs it waits on. Unknown IDs are refused when the task is created or edited, and an edit that would close a loop is rejected with the tasks involved named.
*   **Critical path:**
    *   The critical path method runs over the dependency graph: earliest and latest start/finish per task, slack, and the zero-slack chain. Written to a "Critical Path" sheet or shown in the sidebar's Plan tab. Tasks planned to start before something they wait on has finished are reported rather than quietly rescheduled.
*   **Gantt Chart Visualization:**
    *   A real stacked bar chart on the "Gantt Chart" sheet, built with the Sheets charting API: an invisible first series positions each bar at its offset from the project start, the visible second series is the task's duration.
*   **Progress Tracking:**
    *   Track the progress of individual tasks and the overall project.
*   **Team Collaboration:**
    *   Assign tasks to team members; workload per assignee (open tasks, completed, overdue, scheduled days still open) is counted from the task rows themselves.

## 3. Technical Stack

*   **Backend:** Google Apps Script.
*   **Frontend:** A sidebar built with HTML Service for inputting task details and displaying the Gantt chart.
*   **Data Storage:** All project and task data will be stored in the user's Google Sheet.

## 4. Implementation Roadmap

### Phase 1: Core Task Management (MVP)
*   Implement the core functionality of creating and managing tasks.
*   Create a simple sidebar UI for inputting task details.

### Phase 2: Basic Gantt Chart
*   Generate a basic Gantt chart visualization from the task data.
*   This can be done using conditional formatting in Google Sheets or by rendering a simple chart in the HTML sidebar.

### Phase 3: Progress Tracking
*   Add features to track task and project progress.
*   This could include calculating percentage complete and highlighting overdue tasks.

### Phase 4: Reporting and Dashboards
*   Create simple reports and dashboards to summarize project status.

## 5. Market and Competition

*   **Target Audience:** Small teams, individual project managers, and freelancers.
*   **Key Competitors:** Dedicated project management software like Asana, Trello, Monday.com. Some Google Sheets templates also exist.
*   **Competitive Advantage:**
    *   **Simplicity:** Focuses on essential project management features without overwhelming complexity.
    *   **Integration:** Seamlessly integrated with Google Sheets, leveraging existing data.
    *   **Cost-Effective:** A free alternative to paid project management tools.

## 6. Go-To-Market Strategy

*   **Positioning:** "Your simple project manager, right in Google Sheets."
*   **Distribution:** Publish on the Google Workspace Marketplace.
*   **Content:** Create tutorials on how to use ProjectFlow for common project management scenarios.

## 7. Technical Feasibility and Quotas

*   The application is technically feasible using Google Apps Script.
*   **Quotas to consider:**
    *   **Script runtime:** Generating complex Gantt charts for very large projects could be slow.
*   **Important Considerations:**
    *   The add-on will not replace a full-fledged project management system for complex needs.
    *   The user interface should be designed to be as clear and simple as possible.
