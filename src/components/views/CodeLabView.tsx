import { useState } from 'react';
import { BookmarkPlus, Play } from 'lucide-react';
import type { AetherIdentity, ProjectItem } from '../../types/aether';
import { aetherApi } from '../../lib/api';
import { MarkdownView } from '../MarkdownView';

interface CodeLabViewProps {
  identity: AetherIdentity;
  projects: ProjectItem[];
  activeProjectId: string | null;
  selectedModel: string;
  onProjectUpdated: (project: ProjectItem) => void;
  onSystemHistoryRefresh: () => Promise<void>;
}

export function CodeLabView({
  identity,
  projects,
  activeProjectId,
  selectedModel,
  onProjectUpdated,
  onSystemHistoryRefresh,
}: CodeLabViewProps) {
  const [language, setLanguage] = useState('TypeScript');
  const [mode, setMode] = useState('review');
  const [model, setModel] = useState(selectedModel);
  const [objective, setObjective] = useState('');
  const [code, setCode] = useState(
    `function binarySearch(arr: number[], target: number): number {\n  let lo = 0;\n  let hi = arr.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >> 1;\n    if (arr[mid] === target) return mid;\n    if (arr[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}`,
  );
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSavedNote(null);
    try {
      const res = await aetherApi.analyzeCode({
        code,
        objective,
        language,
        mode,
        model,
      });
      setAnalysis(res.analysis);
      await onSystemHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAppendToProject = async () => {
    if (!activeProject || !analysis) return;
    try {
      const updatedNotes = `${activeProject.notes}\n\n[Code Lab · ${new Date().toLocaleDateString()}]\n${analysis.slice(0, 1800)}`.trim();
      const res = await aetherApi.updateProject(activeProject.id, { notes: updatedNotes });
      onProjectUpdated(res.project);
      setSavedNote(`Appended analysis to project "${activeProject.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update project notes.');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-100">Code Lab</h1>
          <p className="mt-1 text-sm text-slate-400">
            Analyze algorithms, diagnose bugs, and design clean modules grounded in your active
            project context.
          </p>
        </div>
        {activeProject && (
          <div className="text-xs text-slate-400">
            Active Project: <span className="text-cyan-300">{activeProject.title}</span>
          </div>
        )}
      </header>

      <form onSubmit={handleAnalyze} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Analysis Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="review">Code Review & Edge Cases</option>
              <option value="debug">Root-Cause Debugging</option>
              <option value="optimize">Complexity & Performance</option>
              <option value="explain">First-Principles Walkthrough</option>
              <option value="architecture">Refactor & Architecture</option>
            </select>

            <select
              aria-label="Programming Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="TypeScript">TypeScript</option>
              <option value="Python">Python</option>
              <option value="Rust">Rust</option>
              <option value="SQL">SQL</option>
              <option value="Go">Go</option>
            </select>

            <select
              aria-label="Code Lab Model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              {identity.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="Objective (e.g., Check integer overflow & add boundary tests)..."
            className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          <textarea
            rows={14}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            className="w-full rounded-md border border-slate-800 bg-[#050811] p-3.5 font-mono text-[13px] leading-relaxed text-slate-200 focus:border-cyan-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{loading ? 'Analyzing...' : 'Run Code Analysis'}</span>
          </button>
        </div>

        <div className="flex flex-col gap-4 rounded-xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Engineering Output
            </h2>
            {analysis && activeProject && (
              <button
                type="button"
                onClick={handleAppendToProject}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#060913] px-2.5 py-1 text-xs text-cyan-200 hover:border-cyan-500/50 whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save to Project</span>
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2.5 text-xs text-amber-200">
              {error}
            </div>
          )}

          {savedNote && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3 py-2 text-xs text-cyan-200">
              {savedNote}
            </div>
          )}

          {analysis ? (
            <div className="max-h-[540px] overflow-y-auto pr-1">
              <MarkdownView content={analysis} />
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-slate-400">
              Submit code or an engineering goal to inspect complexity, edge cases, and design
              improvements.
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
