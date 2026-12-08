# ProjectFlow System Design Document

## System Architecture Overview

ProjectFlow is designed as a comprehensive project management platform leveraging Google Apps Script and Google Sheets as its foundation while providing sophisticated project planning, resource management, and workflow automation capabilities. The system follows a modular, service-oriented architecture that enables scalability and maintainability.

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────┐
│                  ProjectFlow Platform                   │
├─────────────────────────────────────────────────────────┤
│  User Interface Layer                                   │
│  ├── Interactive Gantt Chart Visualization             │
│  ├── Project Planning Dashboard                         │
│  ├── Resource Management Console                        │
│  ├── Analytics and Reporting Interface                  │
│  └── Mobile-Responsive Progressive Web App              │
├─────────────────────────────────────────────────────────┤
│  Business Logic Layer                                   │
│  ├── Project Management Engine                          │
│  ├── Resource Allocation and Planning Service           │
│  ├── Workflow Automation Engine                         │
│  ├── Analytics and Intelligence Engine                  │
│  ├── Schedule and Timeline Management                   │
│  └── Collaboration and Communication Hub                │
├─────────────────────────────────────────────────────────┤
│  Data Management Layer                                  │
│  ├── Google Sheets Data Persistence                     │
│  ├── Real-time Synchronization Service                  │
│  ├── Data Validation and Integrity Engine               │
│  ├── Caching and Performance Optimization               │
│  └── Audit and Version Control System                   │
├─────────────────────────────────────────────────────────┤
│  Integration and External Services                      │
│  ├── Google Workspace Services Integration              │
│  ├── Third-party Project Management Tools               │
│  ├── Financial and ERP System Connectors                │
│  ├── Authentication and Security Services               │
│  └── Notification and Communication Services            │
└─────────────────────────────────────────────────────────┘
```

## Core Components Design

### 1. Project Management Engine

**Purpose:** Central orchestrator for all project-related operations, task management, and project lifecycle coordination.

**Key Classes:**
```javascript
class ProjectManagementEngine {
  constructor() {
    this.projectManager = new ProjectManager();
    this.taskManager = new TaskManager();
    this.dependencyManager = new DependencyManager();
    this.milestoneManager = new MilestoneManager();
    this.templateManager = new TemplateManager();
  }
  
  createProject(projectData) {
    const project = new Project(projectData);
    project.validate();
    this.applyProjectTemplate(project);
    return this.projectManager.save(project);
  }
  
  updateProjectStructure(projectId, structureChanges) {
    // Handles hierarchical project structure updates
  }
  
  calculateCriticalPath(projectId) {
    // Implements Critical Path Method (CPM) algorithm
  }
  
  generateProjectSchedule(projectId) {
    // Creates optimized project schedule with resource constraints
  }
}

class Project {
  constructor(data) {
    this.id = data.id || this.generateId();
    this.name = data.name;
    this.description = data.description;
    this.startDate = new Date(data.startDate);
    this.endDate = new Date(data.endDate);
    this.status = data.status || 'Planning';
    this.priority = data.priority || 'Medium';
    this.budget = data.budget || 0;
    this.currency = data.currency || 'USD';
    this.owner = data.owner;
    this.stakeholders = data.stakeholders || [];
    this.phases = data.phases || [];
    this.customFields = data.customFields || {};
    this.methodology = data.methodology || 'Traditional';
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }
  
  validate() {
    if (!this.name || this.name.trim() === '') {
      throw new Error('Project name is required');
    }
    if (this.endDate <= this.startDate) {
      throw new Error('End date must be after start date');
    }
  }
  
  addPhase(phase) {
    phase.projectId = this.id;
    this.phases.push(phase);
    this.updateTimeline();
  }
  
  calculateProgress() {
    if (this.phases.length === 0) return 0;
    
    const totalTasks = this.phases.reduce((sum, phase) => sum + phase.tasks.length, 0);
    const completedTasks = this.phases.reduce((sum, phase) => 
      sum + phase.tasks.filter(task => task.status === 'Completed').length, 0
    );
    
    return totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  }
}

class TaskManager {
  createTask(projectId, taskData) {
    const task = new Task(taskData);
    task.projectId = projectId;
    task.validate();
    return this.persistTask(task);
  }
  
  updateTaskDependencies(taskId, dependencies) {
    const task = this.getTask(taskId);
    task.dependencies = dependencies;
    this.validateDependencies(task);
    this.recalculateSchedule(task.projectId);
  }
  
  assignResources(taskId, resources) {
    const task = this.getTask(taskId);
    const conflicts = this.checkResourceConflicts(resources, task.startDate, task.endDate);
    
    if (conflicts.length > 0) {
      throw new Error(`Resource conflicts detected: ${conflicts.join(', ')}`);
    }
    
    task.assignedResources = resources;
    this.persistTask(task);
  }
}

class Task {
  constructor(data) {
    this.id = data.id || this.generateId();
    this.name = data.name;
    this.description = data.description;
    this.wbsCode = data.wbsCode;
    this.startDate = data.startDate ? new Date(data.startDate) : null;
    this.endDate = data.endDate ? new Date(data.endDate) : null;
    this.duration = data.duration || 1;
    this.effort = data.effort || 0;
    this.status = data.status || 'Not Started';
    this.priority = data.priority || 'Medium';
    this.assignedResources = data.assignedResources || [];
    this.dependencies = data.dependencies || [];
    this.deliverables = data.deliverables || [];
    this.skillsRequired = data.skillsRequired || [];
    this.estimatedCost = data.estimatedCost || 0;
    this.actualCost = data.actualCost || 0;
    this.percentComplete = data.percentComplete || 0;
    this.parentTaskId = data.parentTaskId;
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }
  
  validate() {
    if (!this.name || this.name.trim() === '') {
      throw new Error('Task name is required');
    }
    if (this.duration <= 0) {
      throw new Error('Task duration must be positive');
    }
  }
  
  calculateEarliestStart() {
    if (this.dependencies.length === 0) {
      return this.project.startDate;
    }
    
    return Math.max(
      ...this.dependencies.map(dep => dep.task.calculateEarliestFinish())
    );
  }
  
  calculateLatestStart() {
    return new Date(this.calculateLatestFinish().getTime() - (this.duration * 24 * 60 * 60 * 1000));
  }
  
  isOnCriticalPath() {
    return this.calculateEarliestStart().getTime() === this.calculateLatestStart().getTime();
  }
}
```

**Project Configuration Schema:**
```json
{
  "projectId": "string",
  "configuration": {
    "methodology": "Traditional|Agile|Hybrid",
    "workingDays": [1, 2, 3, 4, 5],
    "workingHours": {
      "start": "09:00",
      "end": "17:00"
    },
    "holidays": ["2024-12-25", "2024-01-01"],
    "timeZone": "America/New_York",
    "currency": "USD",
    "budgetTrackingEnabled": true,
    "riskManagementEnabled": true,
    "changeControlEnabled": true
  },
  "customFields": [
    {
      "id": "string",
      "name": "string",
      "type": "text|number|date|dropdown|boolean",
      "required": boolean,
      "options": ["array for dropdown"]
    }
  ]
}
```

### 2. Resource Allocation and Planning Service

**Purpose:** Manages team members, skills, availability, and optimal resource allocation across projects and tasks.

**Architecture:**
```javascript
class ResourceManagementService {
  constructor() {
    this.resourceManager = new ResourceManager();
    this.capacityPlanner = new CapacityPlanner();
    this.skillManager = new SkillManager();
    this.allocationOptimizer = new AllocationOptimizer();
  }
  
  allocateResources(projectId, requirements) {
    const availableResources = this.resourceManager.getAvailableResources();
    const skillMatches = this.skillManager.matchSkills(requirements);
    const optimal = this.allocationOptimizer.optimize(skillMatches, requirements);
    
    return this.createAllocation(optimal);
  }
  
  checkResourceConflicts(resourceId, startDate, endDate) {
    return this.resourceManager.getConflicts(resourceId, startDate, endDate);
  }
  
  forecastResourceNeeds(projectId, timeframe) {
    // Predicts resource requirements for future project phases
  }
}

class Resource {
  constructor(data) {
    this.id = data.id || this.generateId();
    this.name = data.name;
    this.email = data.email;
    this.role = data.role;
    this.department = data.department;
    this.skills = data.skills || [];
    this.availability = data.availability || 1.0; // 100% availability
    this.hourlyRate = data.hourlyRate || 0;
    this.capacity = data.capacity || 40; // hours per week
    this.location = data.location;
    this.timezone = data.timezone;
    this.manager = data.manager;
    this.isActive = data.isActive !== false;
    this.customAttributes = data.customAttributes || {};
  }
  
  getAvailableHours(startDate, endDate) {
    // Calculates available hours considering existing allocations
  }
  
  hasSkill(skillId, minimumLevel = 1) {
    const skill = this.skills.find(s => s.id === skillId);
    return skill && skill.level >= minimumLevel;
  }
  
  getCurrentUtilization() {
    // Calculates current utilization percentage
  }
}

class CapacityPlanner {
  planCapacity(projectId, requirements) {
    const project = this.getProject(projectId);
    const tasks = this.getAllTasks(projectId);
    const resourceNeeds = this.calculateResourceNeeds(tasks);
    
    return {
      totalCapacityRequired: this.sumCapacity(resourceNeeds),
      capacityBySkill: this.groupBySkill(resourceNeeds),
      capacityOverTime: this.distributeOverTime(resourceNeeds, project.timeline),
      recommendations: this.generateRecommendations(resourceNeeds)
    };
  }
  
  identifyBottlenecks(projectId) {
    // Identifies resource bottlenecks and capacity constraints
  }
  
  optimizeAllocation(projectId, constraints) {
    // Uses optimization algorithms for resource allocation
  }
}

class AllocationOptimizer {
  optimize(resources, requirements, constraints = {}) {
    // Implements optimization algorithms for resource allocation
    const optimizer = new GeneticAlgorithmOptimizer();
    return optimizer.findOptimalAllocation(resources, requirements, constraints);
  }
  
  calculateAllocationScore(allocation) {
    // Scores allocation based on skill match, cost, availability
  }
  
  suggestReallocation(currentAllocation, newRequirements) {
    // Suggests optimal reallocation when requirements change
  }
}
```

**Resource Allocation Data Model:**
```json
{
  "allocation": {
    "id": "string",
    "projectId": "string",
    "taskId": "string",
    "resourceId": "string",
    "startDate": "ISO8601 datetime",
    "endDate": "ISO8601 datetime",
    "allocatedHours": number,
    "utilization": number,
    "role": "string",
    "cost": number,
    "status": "Planned|Confirmed|In Progress|Completed",
    "skillsUtilized": ["array of skill IDs"],
    "notes": "string"
  }
}
```

### 3. Schedule and Timeline Management

**Purpose:** Manages project schedules, critical path analysis, and timeline optimization with dependency management.

**Design:**
```javascript
class ScheduleManager {
  constructor() {
    this.criticalPathCalculator = new CriticalPathCalculator();
    this.scheduleOptimizer = new ScheduleOptimizer();
    this.dependencyResolver = new DependencyResolver();
    this.ganttEngine = new GanttChartEngine();
  }
  
  generateSchedule(projectId, constraints = {}) {
    const project = this.getProject(projectId);
    const tasks = this.getAllTasks(projectId);
    const dependencies = this.getDependencies(projectId);
    
    const schedule = this.scheduleOptimizer.optimize(tasks, dependencies, constraints);
    const criticalPath = this.criticalPathCalculator.calculate(schedule);
    
    return {
      schedule: schedule,
      criticalPath: criticalPath,
      projectDuration: this.calculateDuration(schedule),
      milestones: this.identifyMilestones(schedule),
      risks: this.identifyScheduleRisks(schedule)
    };
  }
  
  updateSchedule(projectId, changes) {
    // Propagates schedule changes through dependency network
  }
  
  analyzeImpact(projectId, proposedChanges) {
    // Analyzes impact of proposed changes on overall schedule
  }
}

class CriticalPathCalculator {
  calculate(tasks, dependencies) {
    // Implements Critical Path Method (CPM)
    const network = this.buildNetworkDiagram(tasks, dependencies);
    const forwardPass = this.calculateForwardPass(network);
    const backwardPass = this.calculateBackwardPass(network);
    
    return this.identifyCriticalPath(network, forwardPass, backwardPass);
  }
  
  buildNetworkDiagram(tasks, dependencies) {
    // Creates network diagram for CPM analysis
  }
  
  calculateForwardPass(network) {
    // Calculates earliest start/finish times
  }
  
  calculateBackwardPass(network) {
    // Calculates latest start/finish times
  }
  
  identifyCriticalPath(network, forward, backward) {
    // Identifies critical path tasks with zero float
  }
}

class GanttChartEngine {
  generateGanttData(projectId) {
    const project = this.getProject(projectId);
    const tasks = this.getAllTasks(projectId);
    const resources = this.getResourceAllocations(projectId);
    
    return {
      timeScale: this.calculateTimeScale(project.startDate, project.endDate),
      taskBars: this.createTaskBars(tasks),
      dependencyArrows: this.createDependencyArrows(tasks),
      resourceLoading: this.createResourceLoading(resources),
      milestones: this.createMilestoneMarkers(project.milestones),
      criticalPath: this.highlightCriticalPath(tasks)
    };
  }
  
  createTaskBars(tasks) {
    return tasks.map(task => ({
      id: task.id,
      name: task.name,
      start: task.startDate,
      end: task.endDate,
      progress: task.percentComplete,
      critical: task.isOnCriticalPath(),
      resources: task.assignedResources,
      color: this.getTaskColor(task)
    }));
  }
  
  updateGanttVisualization(projectId, viewOptions) {
    // Updates Gantt chart based on view preferences
  }
}

class ScheduleOptimizer {
  optimize(tasks, dependencies, constraints) {
    // Implements Resource-Constrained Project Scheduling
    const scheduler = new ResourceConstrainedScheduler();
    return scheduler.schedule(tasks, dependencies, constraints);
  }
  
  levelResources(schedule) {
    // Implements resource leveling algorithms
  }
  
  crashSchedule(schedule, targetDate, maxCost) {
    // Implements schedule crashing optimization
  }
}
```

### 4. Analytics and Intelligence Engine

**Purpose:** Provides comprehensive project analytics, predictive insights, and performance intelligence.

**Components:**
```javascript
class AnalyticsEngine {
  constructor() {
    this.metricsCalculator = new ProjectMetricsCalculator();
    this.predictiveAnalyzer = new PredictiveAnalyzer();
    this.performanceTracker = new PerformanceTracker();
    this.riskAnalyzer = new RiskAnalyzer();
    this.evmCalculator = new EarnedValueCalculator();
  }
  
  generateProjectDashboard(projectId) {
    const project = this.getProject(projectId);
    const metrics = this.metricsCalculator.calculateAll(projectId);
    const predictions = this.predictiveAnalyzer.forecast(projectId);
    const risks = this.riskAnalyzer.assess(projectId);
    
    return {
      overview: this.createProjectOverview(project, metrics),
      performance: this.createPerformanceMetrics(metrics),
      predictions: predictions,
      risks: risks,
      recommendations: this.generateRecommendations(metrics, predictions, risks)
    };
  }
  
  analyzePortfolio(portfolioId) {
    // Provides portfolio-level analytics and insights
  }
  
  benchmarkProject(projectId, benchmarkSet) {
    // Compares project performance against benchmarks
  }
}

class ProjectMetricsCalculator {
  calculateAll(projectId) {
    return {
      schedule: this.calculateScheduleMetrics(projectId),
      cost: this.calculateCostMetrics(projectId),
      scope: this.calculateScopeMetrics(projectId),
      quality: this.calculateQualityMetrics(projectId),
      resources: this.calculateResourceMetrics(projectId),
      stakeholder: this.calculateStakeholderMetrics(projectId)
    };
  }
  
  calculateScheduleMetrics(projectId) {
    const project = this.getProject(projectId);
    const tasks = this.getAllTasks(projectId);
    
    return {
      scheduleVariance: this.calculateScheduleVariance(project),
      schedulePerformanceIndex: this.calculateSPI(project),
      criticalPathLength: this.calculateCriticalPathLength(tasks),
      averageTaskDuration: this.calculateAverageTaskDuration(tasks),
      onTimeDeliveryRate: this.calculateOnTimeDeliveryRate(tasks)
    };
  }
  
  calculateCostMetrics(projectId) {
    const project = this.getProject(projectId);
    
    return {
      budgetVariance: project.actualCost - project.plannedCost,
      costPerformanceIndex: this.calculateCPI(project),
      burnRate: this.calculateBurnRate(project),
      forecastAtCompletion: this.calculateEAC(project),
      costEfficiency: this.calculateCostEfficiency(project)
    };
  }
}

class EarnedValueCalculator {
  calculate(projectId) {
    const project = this.getProject(projectId);
    const tasks = this.getAllTasks(projectId);
    
    const plannedValue = this.calculatePV(tasks);
    const earnedValue = this.calculateEV(tasks);
    const actualCost = this.calculateAC(tasks);
    
    return {
      pv: plannedValue,
      ev: earnedValue,
      ac: actualCost,
      cv: earnedValue - actualCost, // Cost Variance
      sv: earnedValue - plannedValue, // Schedule Variance
      cpi: earnedValue / actualCost, // Cost Performance Index
      spi: earnedValue / plannedValue, // Schedule Performance Index
      eac: this.calculateEAC(actualCost, earnedValue, plannedValue), // Estimate at Completion
      etc: this.calculateETC(actualCost, earnedValue, plannedValue), // Estimate to Complete
      vac: project.budget - this.calculateEAC(actualCost, earnedValue, plannedValue) // Variance at Completion
    };
  }
  
  calculatePV(tasks) {
    // Calculates Planned Value based on baseline schedule
  }
  
  calculateEV(tasks) {
    // Calculates Earned Value based on work completed
  }
  
  calculateAC(tasks) {
    // Calculates Actual Cost from resource time tracking
  }
}

class PredictiveAnalyzer {
  forecast(projectId) {
    const historicalData = this.getHistoricalData(projectId);
    const currentMetrics = this.getCurrentMetrics(projectId);
    
    return {
      completionDate: this.predictCompletionDate(historicalData, currentMetrics),
      finalCost: this.predictFinalCost(historicalData, currentMetrics),
      riskProbabilities: this.predictRisks(historicalData, currentMetrics),
      resourceRequirements: this.predictResourceNeeds(historicalData, currentMetrics),
      qualityMetrics: this.predictQualityOutcomes(historicalData, currentMetrics)
    };
  }
  
  predictCompletionDate(historical, current) {
    // Uses machine learning algorithms for date prediction
    const model = new TimeSeriesPredictor();
    return model.predict(historical.completionTrends, current.progress);
  }
  
  predictFinalCost(historical, current) {
    // Predicts final project cost using regression analysis
  }
  
  identifyTrends(projectId, timeWindow) {
    // Identifies trends in project metrics over time
  }
}
```

**Analytics Data Model:**
```json
{
  "projectAnalytics": {
    "projectId": "string",
    "reportDate": "ISO8601 datetime",
    "performance": {
      "schedule": {
        "plannedValue": number,
        "earnedValue": number,
        "scheduleVariance": number,
        "schedulePerformanceIndex": number
      },
      "cost": {
        "budgetAtCompletion": number,
        "actualCost": number,
        "costVariance": number,
        "costPerformanceIndex": number,
        "estimateAtCompletion": number
      },
      "scope": {
        "totalTasks": number,
        "completedTasks": number,
        "scopeChanges": number,
        "completionPercentage": number
      }
    },
    "predictions": {
      "estimatedCompletionDate": "ISO8601 datetime",
      "confidence": number,
      "estimatedFinalCost": number,
      "riskScore": number
    },
    "recommendations": [
      {
        "type": "schedule|cost|resource|risk",
        "priority": "High|Medium|Low",
        "description": "string",
        "impact": "string",
        "actionItems": ["array"]
      }
    ]
  }
}
```

## Data Architecture and Schema Design

### Google Sheets Data Structure

**Projects Master Sheet:**
```
Column A: Project ID
Column B: Project Name
Column C: Description
Column D: Start Date
Column E: End Date
Column F: Status
Column G: Priority
Column H: Budget
Column I: Actual Cost
Column J: Owner Email
Column K: Methodology
Column L: Progress %
Column M: Created Date
Column N: Last Updated
Column O: Custom Fields JSON
```

**Tasks Sheet:**
```
Column A: Task ID
Column B: Project ID
Column C: Parent Task ID
Column D: WBS Code
Column E: Task Name
Column F: Description
Column G: Start Date
Column H: End Date
Column I: Duration (days)
Column J: Effort (hours)
Column K: Status
Column L: Priority
Column M: % Complete
Column N: Assigned Resources
Column O: Dependencies JSON
Column P: Skills Required
Column Q: Estimated Cost
Column R: Actual Cost
Column S: Deliverables JSON
Column T: Created Date
Column U: Updated Date
```

**Resources Sheet:**
```
Column A: Resource ID
Column B: Name
Column C: Email
Column D: Role
Column E: Department
Column F: Skills JSON
Column G: Hourly Rate
Column H: Availability %
Column I: Capacity (hours/week)
Column J: Location
Column K: Timezone
Column L: Manager Email
Column M: Is Active
Column N: Custom Attributes JSON
```

**Resource Allocations Sheet:**
```
Column A: Allocation ID
Column B: Project ID
Column C: Task ID
Column D: Resource ID
Column E: Start Date
Column F: End Date
Column G: Allocated Hours
Column H: Utilization %
Column I: Role in Task
Column J: Cost
Column K: Status
Column L: Created Date
Column M: Updated Date
```

**Project Analytics Sheet:**
```
Column A: Project ID
Column B: Report Date
Column C: Metric Type
Column D: Metric Value
Column E: Baseline Value
Column F: Variance
Column G: Trend
Column H: Calculated Date
```

### Data Synchronization and Performance

```javascript
class DataSynchronizationManager {
  constructor() {
    this.cache = new MultiLevelCache();
    this.lock = LockService.getDocumentLock();
    this.changeTracker = new ChangeTracker();
    this.conflictResolver = new ConflictResolver();
  }
  
  synchronizeProjectData(projectId) {
    try {
      this.lock.waitLock(30000);
      
      const changes = this.changeTracker.getChanges(projectId);
      const conflicts = this.detectConflicts(changes);
      
      if (conflicts.length > 0) {
        const resolved = this.conflictResolver.resolve(conflicts);
        changes = this.applyResolutions(changes, resolved);
      }
      
      this.applyChanges(projectId, changes);
      this.updateCache(projectId);
      this.notifySubscribers(projectId, changes);
      
    } finally {
      this.lock.releaseLock();
    }
  }
  
  optimizeDataQueries(queryParameters) {
    // Implements query optimization for large datasets
  }
  
  manageDataPartitioning(projectId) {
    // Partitions large projects for better performance
  }
}

class MultiLevelCache {
  constructor() {
    this.l1Cache = new Map(); // In-memory cache
    this.l2Cache = CacheService.getScriptCache(); // Script-level cache
    this.l3Cache = CacheService.getDocumentCache(); // Document-level cache
  }
  
  get(key, level = 'all') {
    // Implements cache hierarchy with fallback
    if (level === 'all' || level === 'memory') {
      const memoryResult = this.l1Cache.get(key);
      if (memoryResult) return memoryResult;
    }
    
    if (level === 'all' || level === 'script') {
      const scriptResult = this.l2Cache.get(key);
      if (scriptResult) {
        const parsed = JSON.parse(scriptResult);
        this.l1Cache.set(key, parsed);
        return parsed;
      }
    }
    
    if (level === 'all' || level === 'document') {
      const docResult = this.l3Cache.get(key);
      if (docResult) {
        const parsed = JSON.parse(docResult);
        this.l2Cache.put(key, docResult, 600);
        this.l1Cache.set(key, parsed);
        return parsed;
      }
    }
    
    return null;
  }
  
  set(key, value, ttl = 300) {
    this.l1Cache.set(key, value);
    this.l2Cache.put(key, JSON.stringify(value), ttl);
    this.l3Cache.put(key, JSON.stringify(value), ttl);
  }
}
```

## User Interface Architecture

### Interactive Gantt Chart Component

```html
<!-- Gantt Chart Container -->
<div id="project-gantt-container" class="pf-gantt-container">
  <div class="pf-gantt-toolbar">
    <div class="pf-toolbar-left">
      <button class="pf-btn" onclick="zoomToFit()">Zoom to Fit</button>
      <button class="pf-btn" onclick="showCriticalPath()">Critical Path</button>
      <button class="pf-btn" onclick="toggleDependencies()">Dependencies</button>
    </div>
    <div class="pf-toolbar-center">
      <div class="pf-time-scale-selector">
        <select id="time-scale" onchange="updateTimeScale()">
          <option value="days">Days</option>
          <option value="weeks">Weeks</option>
          <option value="months">Months</option>
        </select>
      </div>
    </div>
    <div class="pf-toolbar-right">
      <button class="pf-btn" onclick="exportGantt()">Export</button>
      <button class="pf-btn" onclick="printGantt()">Print</button>
    </div>
  </div>
  
  <div class="pf-gantt-main">
    <div class="pf-task-list-panel">
      <div class="pf-task-list-header">
        <div class="pf-column" data-field="name">Task Name</div>
        <div class="pf-column" data-field="duration">Duration</div>
        <div class="pf-column" data-field="start">Start Date</div>
        <div class="pf-column" data-field="end">End Date</div>
        <div class="pf-column" data-field="resources">Resources</div>
      </div>
      <div class="pf-task-list-body" id="task-list">
        <!-- Dynamic task list will be inserted here -->
      </div>
    </div>
    
    <div class="pf-gantt-chart-panel">
      <div class="pf-time-header" id="time-header">
        <!-- Dynamic time scale header -->
      </div>
      <div class="pf-gantt-body" id="gantt-body">
        <canvas id="gantt-canvas" class="pf-gantt-canvas"></canvas>
        <div class="pf-dependency-layer" id="dependency-layer">
          <!-- SVG dependency arrows -->
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Task Detail Modal -->
<div id="task-detail-modal" class="pf-modal">
  <div class="pf-modal-content">
    <div class="pf-modal-header">
      <h2 id="task-title">Task Details</h2>
      <button class="pf-close-btn" onclick="closeTaskModal()">&times;</button>
    </div>
    <div class="pf-modal-body">
      <form id="task-form">
        <div class="pf-form-group">
          <label>Task Name</label>
          <input type="text" id="task-name" required>
        </div>
        <div class="pf-form-group">
          <label>Description</label>
          <textarea id="task-description"></textarea>
        </div>
        <div class="pf-form-row">
          <div class="pf-form-group">
            <label>Start Date</label>
            <input type="date" id="task-start-date">
          </div>
          <div class="pf-form-group">
            <label>Duration (days)</label>
            <input type="number" id="task-duration" min="0.1" step="0.1">
          </div>
        </div>
        <div class="pf-form-group">
          <label>Assigned Resources</label>
          <select id="task-resources" multiple>
            <!-- Dynamic resource options -->
          </select>
        </div>
        <div class="pf-form-group">
          <label>Dependencies</label>
          <div id="dependency-selector">
            <!-- Dynamic dependency selection -->
          </div>
        </div>
      </form>
    </div>
    <div class="pf-modal-footer">
      <button class="pf-btn pf-btn-primary" onclick="saveTask()">Save</button>
      <button class="pf-btn pf-btn-secondary" onclick="closeTaskModal()">Cancel</button>
    </div>
  </div>
</div>
```

### Gantt Chart Controller

```javascript
class GanttChartController {
  constructor(containerId, projectId) {
    this.container = document.getElementById(containerId);
    this.projectId = projectId;
    this.canvas = document.getElementById('gantt-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.timeScale = 'weeks';
    this.viewPort = new ViewPort();
    this.dragHandler = new DragHandler();
    this.selectionManager = new SelectionManager();
    
    this.initializeGantt();
    this.setupEventHandlers();
  }
  
  async initializeGantt() {
    this.projectData = await ProjectFlowAPI.getProjectData(this.projectId);
    this.scheduleData = await ProjectFlowAPI.getScheduleData(this.projectId);
    
    this.calculateLayout();
    this.renderGantt();
    this.setupInteractivity();
  }
  
  calculateLayout() {
    this.layout = {
      taskRowHeight: 30,
      timeColumnWidth: this.calculateTimeColumnWidth(),
      totalWidth: this.calculateTotalWidth(),
      totalHeight: this.calculateTotalHeight()
    };
    
    this.canvas.width = this.layout.totalWidth;
    this.canvas.height = this.layout.totalHeight;
  }
  
  renderGantt() {
    this.clearCanvas();
    this.renderTimeScale();
    this.renderTaskBars();
    this.renderMilestones();
    this.renderCriticalPath();
    this.renderDependencies();
    this.renderProgressIndicators();
  }
  
  renderTaskBars() {
    this.scheduleData.tasks.forEach((task, index) => {
      const y = index * this.layout.taskRowHeight;
      const x = this.dateToX(task.startDate);
      const width = this.durationToWidth(task.duration);
      
      // Render task bar background
      this.ctx.fillStyle = task.isOnCriticalPath ? '#ff6b6b' : '#4ecdc4';
      this.ctx.fillRect(x, y + 5, width, this.layout.taskRowHeight - 10);
      
      // Render progress overlay
      const progressWidth = width * (task.percentComplete / 100);
      this.ctx.fillStyle = task.isOnCriticalPath ? '#ff5252' : '#26a69a';
      this.ctx.fillRect(x, y + 5, progressWidth, this.layout.taskRowHeight - 10);
      
      // Render task text
      this.ctx.fillStyle = '#000000';
      this.ctx.font = '12px Arial';
      this.ctx.fillText(task.name, x + 5, y + 20);
      
      // Store task bounds for interaction
      this.storeTaskBounds(task.id, x, y, width, this.layout.taskRowHeight);
    });
  }
  
  renderDependencies() {
    const svg = document.getElementById('dependency-layer');
    svg.innerHTML = ''; // Clear existing dependencies
    
    this.scheduleData.dependencies.forEach(dep => {
      const fromTask = this.getTaskBounds(dep.fromTaskId);
      const toTask = this.getTaskBounds(dep.toTaskId);
      
      const arrow = this.createDependencyArrow(fromTask, toTask, dep.type);
      svg.appendChild(arrow);
    });
  }
  
  createDependencyArrow(fromTask, toTask, type) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const pathData = this.calculateArrowPath(fromTask, toTask, type);
    
    path.setAttribute('d', pathData);
    path.setAttribute('stroke', '#666');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('fill', 'none');
    path.setAttribute('marker-end', 'url(#arrowhead)');
    
    return path;
  }
  
  setupInteractivity() {
    this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
    this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
    this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
    this.canvas.addEventListener('dblclick', this.handleDoubleClick.bind(this));
  }
  
  handleMouseDown(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    const task = this.getTaskAtPosition(x, y);
    if (task) {
      this.startTaskDrag(task, x, y);
    }
  }
  
  startTaskDrag(task, startX, startY) {
    this.dragHandler.start(task, startX, startY);
    this.canvas.style.cursor = 'move';
  }
  
  async updateTaskSchedule(taskId, newStartDate, newDuration) {
    try {
      await ProjectFlowAPI.updateTaskSchedule(taskId, {
        startDate: newStartDate,
        duration: newDuration
      });
      
      // Recalculate schedule with dependencies
      this.scheduleData = await ProjectFlowAPI.recalculateSchedule(this.projectId);
      this.renderGantt();
      
    } catch (error) {
      this.showError('Failed to update task schedule: ' + error.message);
      this.revertTaskPosition(taskId);
    }
  }
  
  exportGantt(format = 'png') {
    switch(format) {
      case 'png':
        return this.canvas.toDataURL('image/png');
      case 'pdf':
        return this.generatePDF();
      case 'svg':
        return this.generateSVG();
    }
  }
}

class ViewPort {
  constructor() {
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
  }
  
  zoomToFit(projectData) {
    const projectDuration = this.calculateProjectDuration(projectData);
    const availableWidth = this.getAvailableWidth();
    this.zoom = availableWidth / projectDuration;
  }
  
  panToDate(targetDate) {
    const x = this.dateToX(targetDate);
    this.panX = -x + (this.getAvailableWidth() / 2);
  }
  
  zoomIn(factor = 1.2) {
    this.zoom *= factor;
    this.constrainZoom();
  }
  
  zoomOut(factor = 0.8) {
    this.zoom *= factor;
    this.constrainZoom();
  }
}

class DragHandler {
  constructor() {
    this.isDragging = false;
    this.draggedTask = null;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.originalTaskDate = null;
  }
  
  start(task, x, y) {
    this.isDragging = true;
    this.draggedTask = task;
    this.dragStartX = x;
    this.dragStartY = y;
    this.originalTaskDate = new Date(task.startDate);
  }
  
  move(x, y) {
    if (!this.isDragging) return;
    
    const deltaX = x - this.dragStartX;
    const newDate = this.xToDate(this.dateToX(this.originalTaskDate) + deltaX);
    
    this.updateTaskPreview(this.draggedTask.id, newDate);
  }
  
  end() {
    if (this.isDragging && this.draggedTask) {
      this.commitTaskMove(this.draggedTask);
    }
    
    this.isDragging = false;
    this.draggedTask = null;
  }
}
```

## Mobile Progressive Web App Architecture

### PWA Configuration and Service Worker

```javascript
// service-worker.js
const CACHE_NAME = 'projectflow-v1.0';
const urlsToCache = [
  '/',
  '/styles/main.css',
  '/scripts/main.js',
  '/scripts/gantt.js',
  '/scripts/mobile.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        // Return cached version or fetch from network
        return response || fetch(event.request);
      })
  );
});

// Background sync for offline changes
self.addEventListener('sync', event => {
  if (event.tag === 'project-sync') {
    event.waitUntil(syncProjectData());
  }
});

async function syncProjectData() {
  const offlineChanges = await getOfflineChanges();
  
  for (const change of offlineChanges) {
    try {
      await syncChange(change);
      await markChangeAsSynced(change.id);
    } catch (error) {
      console.error('Sync failed:', error);
    }
  }
}
```

### Mobile-Optimized Interface

```javascript
class MobileProjectInterface {
  constructor() {
    this.touchManager = new TouchManager();
    this.offlineManager = new OfflineManager();
    this.geolocationManager = new GeolocationManager();
    
    this.setupMobileOptimizations();
  }
  
  setupMobileOptimizations() {
    // Touch-optimized Gantt chart
    this.setupTouchGantt();
    
    // Swipe navigation
    this.setupSwipeNavigation();
    
    // Offline capability
    this.setupOfflineCapability();
    
    // Mobile-specific features
    this.setupMobileFeatures();
  }
  
  setupTouchGantt() {
    this.touchManager.onPinchZoom('.pf-gantt-canvas', (scale) => {
      this.ganttController.setZoom(scale);
    });
    
    this.touchManager.onPan('.pf-gantt-canvas', (deltaX, deltaY) => {
      this.ganttController.pan(deltaX, deltaY);
    });
    
    this.touchManager.onLongPress('.pf-task-bar', (element) => {
      this.showTaskContextMenu(element);
    });
  }
  
  setupSwipeNavigation() {
    this.touchManager.onSwipe('.pf-project-view', (direction) => {
      switch(direction) {
        case 'left':
          this.navigateToNextView();
          break;
        case 'right':
          this.navigateToPreviousView();
          break;
        case 'up':
          this.showProjectDetails();
          break;
        case 'down':
          this.showTaskList();
          break;
      }
    });
  }
  
  setupOfflineCapability() {
    this.offlineManager.onOffline(() => {
      this.showOfflineIndicator();
      this.switchToOfflineMode();
    });
    
    this.offlineManager.onOnline(() => {
      this.hideOfflineIndicator();
      this.syncPendingChanges();
    });
  }
  
  setupMobileFeatures() {
    // Camera integration for task documentation
    this.setupCameraIntegration();
    
    // GPS for location-based tasks
    this.setupLocationTracking();
    
    // Voice input for quick task creation
    this.setupVoiceInput();
  }
}

class TouchManager {
  constructor() {
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchMoved = false;
    this.longPressTimer = null;
  }
  
  onPinchZoom(selector, callback) {
    const element = document.querySelector(selector);
    let initialDistance = 0;
    
    element.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        initialDistance = this.getDistance(e.touches[0], e.touches[1]);
      }
    });
    
    element.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2) {
        const currentDistance = this.getDistance(e.touches[0], e.touches[1]);
        const scale = currentDistance / initialDistance;
        callback(scale);
      }
    });
  }
  
  onLongPress(selector, callback) {
    const element = document.querySelector(selector);
    
    element.addEventListener('touchstart', (e) => {
      this.longPressTimer = setTimeout(() => {
        callback(e.target);
      }, 800);
    });
    
    element.addEventListener('touchend', () => {
      clearTimeout(this.longPressTimer);
    });
  }
  
  getDistance(touch1, touch2) {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
```

## Integration Architecture

### Google Workspace Integration Hub

```javascript
class GoogleWorkspaceIntegration {
  constructor() {
    this.calendarService = new GoogleCalendarService();
    this.driveService = new GoogleDriveService();
    this.gmailService = new GoogleGmailService();
    this.meetService = new GoogleMeetService();
    this.docsService = new GoogleDocsService();
  }
  
  syncProjectToCalendar(projectId) {
    const project = this.getProject(projectId);
    const tasks = this.getProjectTasks(projectId);
    const milestones = this.getProjectMilestones(projectId);
    
    // Create project calendar
    const calendarId = this.calendarService.createProjectCalendar(project.name);
    
    // Add task events
    tasks.forEach(task => {
      if (task.startDate && task.endDate) {
        this.calendarService.createEvent(calendarId, {
          title: `Task: ${task.name}`,
          description: task.description,
          startDate: task.startDate,
          endDate: task.endDate,
          attendees: task.assignedResources.map(r => r.email),
          reminders: this.calculateTaskReminders(task)
        });
      }
    });
    
    // Add milestone events
    milestones.forEach(milestone => {
      this.calendarService.createEvent(calendarId, {
        title: `Milestone: ${milestone.name}`,
        description: milestone.description,
        date: milestone.dueDate,
        allDay: true,
        attendees: project.stakeholders
      });
    });
    
    return calendarId;
  }
  
  createProjectDocumentation(projectId) {
    const project = this.getProject(projectId);
    
    // Create project folder in Drive
    const folderId = this.driveService.createFolder(`Project: ${project.name}`);
    
    // Create project charter document
    const charterDoc = this.docsService.createDocument(`${project.name} - Project Charter`);
    this.docsService.addContent(charterDoc.id, this.generateProjectCharter(project));
    this.driveService.moveFile(charterDoc.id, folderId);
    
    // Create project plan document
    const planDoc = this.docsService.createDocument(`${project.name} - Project Plan`);
    this.docsService.addContent(planDoc.id, this.generateProjectPlan(project));
    this.driveService.moveFile(planDoc.id, folderId);
    
    // Create risk register spreadsheet
    const riskSheet = this.driveService.createSpreadsheet(`${project.name} - Risk Register`);
    this.populateRiskRegister(riskSheet.id, project.risks);
    this.driveService.moveFile(riskSheet.id, folderId);
    
    return {
      folderId: folderId,
      documents: [charterDoc.id, planDoc.id, riskSheet.id]
    };
  }
  
  setupAutomatedReporting(projectId, reportConfig) {
    const project = this.getProject(projectId);
    
    // Create automated email reports
    const trigger = ScriptApp.newTrigger('sendProjectStatusReport')
      .timeBased()
      .everyWeeks(reportConfig.frequency)
      .onWeekDay(reportConfig.dayOfWeek)
      .create();
    
    // Store trigger configuration
    this.storeReportConfiguration(projectId, {
      triggerId: trigger.getUniqueId(),
      recipients: reportConfig.recipients,
      template: reportConfig.template,
      includeCharts: reportConfig.includeCharts
    });
  }
}

class ThirdPartyIntegrationManager {
  constructor() {
    this.integrations = new Map();
    this.webhookManager = new WebhookManager();
    this.apiManager = new APIManager();
  }
  
  registerIntegration(name, config) {
    this.integrations.set(name, {
      config: config,
      connector: this.createConnector(config),
      active: true
    });
  }
  
  syncWithJira(projectId, jiraConfig) {
    const projectData = this.getProjectData(projectId);
    const jiraConnector = new JiraConnector(jiraConfig);
    
    // Create Jira project
    const jiraProject = jiraConnector.createProject({
      key: projectData.code,
      name: projectData.name,
      description: projectData.description,
      projectTypeKey: 'software'
    });
    
    // Sync tasks as Jira issues
    projectData.tasks.forEach(task => {
      const jiraIssue = jiraConnector.createIssue({
        projectKey: jiraProject.key,
        summary: task.name,
        description: task.description,
        issueType: this.mapTaskTypeToJiraIssueType(task.type),
        assignee: task.assignedResources[0]?.email,
        dueDate: task.endDate
      });
      
      // Store mapping for future synchronization
      this.storeIssueMapping(task.id, jiraIssue.id);
    });
  }
  
  setupBidirectionalSync(projectId, externalSystemConfig) {
    // Set up webhooks for real-time synchronization
    this.webhookManager.createWebhook({
      projectId: projectId,
      externalSystem: externalSystemConfig.system,
      direction: 'bidirectional',
      events: ['task_created', 'task_updated', 'task_deleted'],
      endpoint: externalSystemConfig.webhookUrl,
      authentication: externalSystemConfig.auth
    });
  }
}
```

This comprehensive design document provides a robust architecture for ProjectFlow that balances sophisticated project management capabilities with the practical constraints of the Google Apps Script environment while ensuring scalability, performance, and maintainability.