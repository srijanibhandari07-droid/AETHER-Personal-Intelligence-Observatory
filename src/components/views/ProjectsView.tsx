import { useState } from 'react';
import { CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import type { ProjectItem, RoutineTask, TimeWindow } from '../../types/aether';
import { aetherApi } from '../../lib/api';

interface ProjectsViewProps {
  projects: ProjectItem[];
  activeProjectId: string | null;
  routines: RoutineTask[];
  onProjectsChange: (projects: ProjectItem[]) => void;
  onSetActiveProject: (projectId: string | null) => Promise<void>;
  onRoutinesChange: (routines: RoutineTask[]) => void;
  onRecommendationsUpdated: () => Promise<void>;
}

export function ProjectsView({
  projects,
  activeProjectId,
  routines,
  onProjectsChange,
  onSetActiveProject,
  onRoutinesChange,
  onRecommendationsUpdated,
}: ProjectsViewProps) {
  const [projTitle, setProjTitle] = useState('');
  const [projDomain, setProjDomain] = useState('Engineering');
  const [projType, setProjType] = useState<'research' | 'code' | 'hybrid'>('hybrid');
  const [projMilestone, setProjMilestone] = useState('');
  const [projDue, setProjDue] = useState('');
  const [projDesc, setProjDesc] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskWindow, setTaskWindow] = useState<TimeWindow>('morning');
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [taskCategory, setTaskCategory] = useState<RoutineTask['category']>('deep_work');

  const todayStr = new Date().toISOString().slice(0, 10);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projTitle.trim()) return;
    const res = await aetherApi.createProject({
      title: projTitle.trim(),
      domain: projDomain.trim() || 'General',
      workspaceType: projType,
      nextMilestone: projMilestone.trim() || 'Initial exploration',
      dueDate: projDue,
      description: projDesc.trim(),
    });
    onProjectsChange([res.project, ...projects]);
    setProjTitle('');
    setProjMilestone('');
    setProjDue('');
    setProjDesc('');
    await onRecommendationsUpdated();
  };

  const handleUpdateProjectStatus = async (
    project: ProjectItem,
    status: ProjectItem['status'],
  ) => {
    const res = await aetherApi.updateProject(project.id, { status });
    onProjectsChange(projects.map((p) => (p.id === project.id ? res.project : p)));
    await onRecommendationsUpdated();
  };

  const handleDeleteProject = async (id: string) => {
    await aetherApi.deleteProject(id);
    onProjectsChange(projects.filter((p) => p.id !== id));
    await onRecommendationsUpdated();
  };

  const handleCreateRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const res = await aetherApi.createRoutine({
      title: taskTitle.trim(),
      description: taskDesc.trim(),
      timeWindow: taskWindow,
      priority: taskPriority,
      category: taskCategory,
    });
    onRoutinesChange([res.routine, ...routines]);
    setTaskTitle('');
    setTaskDesc('');
    await onRecommendationsUpdated();
  };

  const handleToggleRoutine = async (task: RoutineTask) => {
    const isDoneToday = task.completedDates.includes(todayStr);
    const res = await aetherApi.updateRoutine(task.id, {
      toggleCompleteToday: !isDoneToday,
    });
    onRoutinesChange(routines.map((r) => (r.id === task.id ? res.routine : r)));
    await onRecommendationsUpdated();
  };

  const handleDeleteRoutine = async (id: string) => {
    await aetherApi.deleteRoutine(id);
    onRoutinesChange(routines.filter((r) => r.id !== id));
    await onRecommendationsUpdated();
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:px-8">
      <header className="border-b border-slate-800/80 pb-5">
        <h1 className="font-display text-2xl font-semibold text-slate-100">
          Projects & Daily Cadence Planner
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage research and engineering workspaces alongside your daily morning-to-night
          schedule so AETHER can recommend what to focus on and when.
        </p>
      </header>

      {/* Section 1: Daily Cadence & Tasks ("When to do what") */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleCreateRoutine}
          className="flex flex-col gap-3.5 self-start rounded-xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-100">
            Add Scheduled Routine or Task
          </h2>
          <input
            type="text"
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task or routine title..."
            className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
          <textarea
            rows={2}
            value={taskDesc}
            onChange={(e) => setTaskDesc(e.target.value)}
            placeholder="Why or what success looks like..."
            className="w-full rounded-md border border-slate-800 bg-[#060913] p-3 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Time Window"
              value={taskWindow}
              onChange={(e) => setTaskWindow(e.target.value as TimeWindow)}
              className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
              <option value="night">Night</option>
              <option value="anytime">Anytime</option>
            </select>
            <select
              aria-label="Priority"
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as 'high' | 'medium' | 'low')}
              className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
          </div>
          <select
            aria-label="Category"
            value={taskCategory}
            onChange={(e) => setTaskCategory(e.target.value as RoutineTask['category'])}
            className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="deep_work">Deep Work / Coding</option>
            <option value="research">Research & Reading</option>
            <option value="reflection">Evening Reflection</option>
            <option value="health">Health & Rest</option>
            <option value="family">Family & Relationships</option>
            <option value="personal">Personal</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add to Daily Cadence</span>
          </button>
        </form>

        <div className="flex flex-col gap-3 lg:col-span-8">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Daily Rhythms & Scheduled Tasks
          </h2>
          {routines.map((r) => {
            const doneToday = r.completedDates.includes(todayStr);
            return (
              <div
                key={r.id}
                className="flex items-start justify-between gap-4 rounded-lg border border-slate-800/80 bg-[#0b1120] p-4"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleRoutine(r)}
                    aria-label={`Toggle ${r.title}`}
                    className="mt-0.5 text-slate-400 hover:text-cyan-300"
                  >
                    {doneToday ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div>
                    <h3
                      className={`font-display text-sm font-semibold ${
                        doneToday ? 'text-slate-400 line-through' : 'text-slate-100'
                      }`}
                    >
                      {r.title}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="capitalize text-cyan-300">{r.timeWindow} window</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{r.priority} priority</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{r.category.replace('_', ' ')}</span>
                    </div>
                    {r.description && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {r.description}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRoutine(r.id)}
                  aria-label={`Delete ${r.title}`}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Project Workspaces */}
      <section className="grid grid-cols-1 gap-8 border-t border-slate-800/80 pt-8 lg:grid-cols-12">
        <form
          onSubmit={handleCreateProject}
          className="flex flex-col gap-3.5 self-start rounded-xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-100">
            New Project Workspace
          </h2>
          <input
            type="text"
            required
            value={projTitle}
            onChange={(e) => setProjTitle(e.target.value)}
            placeholder="Project name..."
            className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={projDomain}
              onChange={(e) => setProjDomain(e.target.value)}
              placeholder="Domain"
              className="rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
            <select
              aria-label="Workspace Type"
              value={projType}
              onChange={(e) => setProjType(e.target.value as 'research' | 'code' | 'hybrid')}
              className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="hybrid">Hybrid</option>
              <option value="research">Research</option>
              <option value="code">Code Lab</option>
            </select>
          </div>
          <input
            type="text"
            value={projMilestone}
            onChange={(e) => setProjMilestone(e.target.value)}
            placeholder="Next concrete milestone..."
            className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
          <label className="space-y-1 text-xs text-slate-400">
            <span>Target Date (optional)</span>
            <input
              type="date"
              value={projDue}
              onChange={(e) => setProjDue(e.target.value)}
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <textarea
            rows={3}
            value={projDesc}
            onChange={(e) => setProjDesc(e.target.value)}
            placeholder="Project scope and objectives..."
            className="w-full rounded-md border border-slate-800 bg-[#060913] p-3 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Project</span>
          </button>
        </form>

        <div className="flex flex-col gap-4 lg:col-span-8">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Project Workspaces ({projects.length})
          </h2>
          {projects.map((p) => {
            const isActive = p.id === activeProjectId;
            return (
              <article
                key={p.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-800/80 bg-[#0b1120] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-100">
                      {p.title}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{p.domain}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{p.workspaceType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize text-cyan-300">{p.status}</span>
                      {p.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">Due {p.dueDate}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSetActiveProject(isActive ? null : p.id)}
                      className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                          : 'border-slate-700 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {isActive ? 'Active Context' : 'Set Active'}
                    </button>
                    <select
                      aria-label={`Status for ${p.title}`}
                      value={p.status}
                      onChange={(e) =>
                        handleUpdateProjectStatus(p, e.target.value as ProjectItem['status'])
                      }
                      className="rounded-md border border-slate-800 bg-[#060913] px-2 py-1 text-xs text-slate-300"
                    >
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteProject(p.id)}
                      aria-label={`Delete ${p.title}`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {p.description && <p className="text-sm text-slate-300">{p.description}</p>}
                <p className="text-xs text-slate-400">
                  Next Milestone: <span className="text-slate-200">{p.nextMilestone}</span>
                </p>
                {p.notes && (
                  <div className="rounded-md border border-slate-800 bg-[#060913] p-3 text-xs whitespace-pre-wrap text-slate-300">
                    {p.notes}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
