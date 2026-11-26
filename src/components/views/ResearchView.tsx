import { useState } from 'react';
import { BookmarkPlus, Globe, Search } from 'lucide-react';
import type { AetherIdentity, Citation, MemoryItem } from '../../types/aether';
import { aetherApi } from '../../lib/api';
import { MarkdownView } from '../MarkdownView';

interface ResearchViewProps {
  identity: AetherIdentity;
  selectedModel: string;
  onSaveToMemory: (memory: MemoryItem) => void;
  onSystemHistoryRefresh: () => Promise<void>;
}

export function ResearchView({
  identity,
  selectedModel,
  onSaveToMemory,
  onSystemHistoryRefresh,
}: ResearchViewProps) {
  const [query, setQuery] = useState('');
  const [model, setModel] = useState(selectedModel);
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await aetherApi.runResearch({
        query: query.trim(),
        model,
        useWebSearch,
      });
      setReport(res.report);
      setCitations(res.citations);
      await onSystemHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research investigation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveReport = async () => {
    if (!report) return;
    try {
      const res = await aetherApi.createMemory({
        title: `Research: ${query.slice(0, 80)}`,
        content: report.slice(0, 4000),
        provenance: 'user_approved',
        tags: ['research', 'synthesis'],
      });
      onSaveToMemory(res.memory);
      setSavedNotice('Saved research synthesis to Memory Universe.');
      await onSystemHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save finding.');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <header className="border-b border-slate-800/80 pb-5">
        <h1 className="font-display text-2xl font-semibold text-slate-100">Research Lab</h1>
        <p className="mt-1 text-sm text-slate-400">
          Structured investigation bench combining your RAG Memory Universe with live Google Search
          grounding.
        </p>
      </header>

      <form
        onSubmit={handleRun}
        className="flex flex-col gap-4 rounded-xl border border-slate-800/80 bg-[#0b1120] p-5"
      >
        <textarea
          rows={3}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter a research question, hypothesis to test, or technical comparison..."
          className="w-full resize-none rounded-md border border-slate-800 bg-[#060913] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Research Model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-md border border-slate-800 bg-[#060913] px-3 py-1.5 font-mono text-xs text-slate-300 focus:border-cyan-500 focus:outline-none"
            >
              {identity.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setUseWebSearch((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                useWebSearch
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-[#060913] text-slate-400'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Google Search Grounding: {useWebSearch ? 'On' : 'Off'}</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
            <span>{loading ? 'Investigating...' : 'Run Investigation'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-4 py-3 text-xs text-cyan-200">
          {savedNotice}
        </div>
      )}

      {report && (
        <section className="flex flex-col gap-5 rounded-xl border border-slate-800/80 bg-[#0b1120] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Investigation Report
            </h2>
            <button
              type="button"
              onClick={handleSaveReport}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#060913] px-3 py-1.5 text-xs font-medium text-cyan-200 hover:border-cyan-500/50 whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save to Memory Universe</span>
            </button>
          </div>

          <MarkdownView content={report} />

          {citations.length > 0 && (
            <div className="border-t border-slate-800/80 pt-4">
              <h3 className="font-display text-xs font-semibold text-slate-300">
                Sources & Citations ({citations.length})
              </h3>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {citations.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-md border border-slate-800 bg-[#060913] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-200">{c.title}</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {c.sourceType.replace('_', ' ')}
                      </span>
                    </div>
                    {c.url && /^https?:\/\//i.test(c.url) ? (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 block truncate text-cyan-300 underline"
                      >
                        {c.url}
                      </a>
                    ) : (
                      <p className="mt-1 line-clamp-2 text-slate-400">{c.snippet}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
