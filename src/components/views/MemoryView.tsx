import { useRef, useState } from 'react';
import { Check, Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { Citation, MemoryItem, MemoryProvenance } from '../../types/aether';
import { aetherApi } from '../../lib/api';

interface MemoryViewProps {
  memories: MemoryItem[];
  onMemoriesChange: (memories: MemoryItem[]) => void;
  onSystemHistoryRefresh: () => Promise<void>;
}

const PROVENANCE_TABS: { id: 'all' | MemoryProvenance; label: string }[] = [
  { id: 'all', label: 'All Provenance' },
  { id: 'user_approved', label: 'User Approved' },
  { id: 'uploaded_document', label: 'Documents' },
  { id: 'project_info', label: 'Projects' },
  { id: 'conversation_history', label: 'Conversations' },
  { id: 'system_summary', label: 'System Summaries' },
  { id: 'fictional_lore', label: 'Fictional Lore' },
];

export function MemoryView({
  memories,
  onMemoriesChange,
  onSystemHistoryRefresh,
}: MemoryViewProps) {
  const [filter, setFilter] = useState<'all' | MemoryProvenance>('all');
  const [semanticQuery, setSemanticQuery] = useState('');
  const [semanticResults, setSemanticResults] = useState<Citation[] | null>(null);
  const [querying, setQuerying] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newProvenance, setNewProvenance] = useState<MemoryProvenance>('user_approved');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered =
    filter === 'all' ? memories : memories.filter((m) => m.provenance === filter);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await aetherApi.createMemory({
        title: newTitle.trim(),
        content: newContent.trim(),
        provenance: newProvenance,
        tags: newTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      onMemoriesChange([res.memory, ...memories]);
      setNewTitle('');
      setNewContent('');
      setNewTags('');
      setStatusMessage('Memory indexed and stored with provenance.');
      await onSystemHistoryRefresh();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to store memory.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleApprove = async (item: MemoryItem) => {
    try {
      const res = await aetherApi.updateMemory(item.id, { approved: !item.approved });
      onMemoriesChange(memories.map((m) => (m.id === item.id ? res.memory : m)));
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await aetherApi.deleteMemory(id);
      onMemoriesChange(memories.filter((m) => m.id !== id));
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleUploadDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const content = await file.text();
      const res = await aetherApi.uploadDocument({
        filename: file.name,
        content,
        tags: ['document', file.name.split('.').pop() || 'text'],
      });
      onMemoriesChange([...res.memories, ...memories]);
      setStatusMessage(`Indexed "${file.name}" into ${res.createdCount} RAG vector chunk(s).`);
      await onSystemHistoryRefresh();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Document ingestion failed.');
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!semanticQuery.trim()) {
      setSemanticResults(null);
      return;
    }
    setQuerying(true);
    try {
      const res = await aetherApi.queryMemories({
        query: semanticQuery.trim(),
        includeUnapprovedSummaries: true,
        includeFictionalLore: true,
      });
      setSemanticResults(res.citations);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'RAG query failed.');
    } finally {
      setQuerying(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-100">Memory Universe</h1>
          <p className="mt-1 text-sm text-slate-400">
            Provenance-verified RAG storage. Generated summaries and fictional AETHER lore are never
            treated as verified user facts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.py"
            onChange={handleUploadDocument}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#0b1120] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-400" />
            <span>Ingest Document</span>
          </button>
          <a
            href="/api/memories/export"
            download="aether-memories-export.json"
            className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#0b1120] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-slate-300" />
            <span>Export JSON</span>
          </a>
        </div>
      </header>

      {statusMessage && (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-4 py-2.5 text-xs text-cyan-200">
          {statusMessage}
        </div>
      )}

      {/* Semantic RAG Query Tester */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-5">
        <form onSubmit={handleSemanticSearch} className="flex flex-col gap-3 sm:flex-row">
          <div className="flex flex-1 items-center gap-2 rounded-md border border-slate-800 bg-[#060913] px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={semanticQuery}
              onChange={(e) => {
                setSemanticQuery(e.target.value);
                if (!e.target.value.trim()) setSemanticResults(null);
              }}
              placeholder="Test vector RAG retrieval (e.g., 'provenance architecture' or 'my project goals')..."
              className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={querying}
            className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
          >
            {querying ? 'Retrieving...' : 'Run RAG Query'}
          </button>
        </form>

        {semanticResults && (
          <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Retrieved {semanticResults.length} matching chunk(s)</span>
              <button
                type="button"
                onClick={() => setSemanticResults(null)}
                className="text-cyan-300 hover:underline"
              >
                Clear Results
              </button>
            </div>
            {semanticResults.length === 0 ? (
              <p className="text-xs text-slate-400">No memories matched above similarity threshold.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {semanticResults.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-slate-800 bg-[#060913] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">{c.title}</span>
                      <span className="font-mono text-cyan-300">
                        score {c.score?.toFixed(3)}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-400">{c.sourceType.replace('_', ' ')}</p>
                    <p className="mt-2 leading-relaxed text-slate-300">{c.snippet}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Add Explicit Memory Form */}
        <form
          onSubmit={handleCreate}
          className="flex flex-col gap-4 self-start rounded-xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-100">
            Store Verified Memory
          </h2>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Title</span>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Preferred Backend Stack"
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Provenance Category</span>
            <select
              value={newProvenance}
              onChange={(e) => setNewProvenance(e.target.value as MemoryProvenance)}
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="user_approved">Explicit User-Approved Memory</option>
              <option value="project_info">Project Specification</option>
              <option value="conversation_history">Conversation Insight</option>
              <option value="system_summary">System Summary (Requires Review)</option>
              <option value="fictional_lore">Fictional AETHER Lore</option>
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Memory Content</span>
            <textarea
              rows={4}
              required
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Write factual context, preferences, or reference notes..."
              className="w-full rounded-md border border-slate-800 bg-[#060913] p-3 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Tags (comma-separated)</span>
            <input
              type="text"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="typescript, preferences, architecture"
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{saving ? 'Indexing...' : 'Save & Embed'}</span>
          </button>
        </form>

        {/* Provenance-Filtered Memory List */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-[#0b1120] p-1">
            {PROVENANCE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-slate-800 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-8 text-center text-sm text-slate-400">
              No memory entries under this provenance category.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filtered.map((mem) => (
                <article
                  key={mem.id}
                  className="flex flex-col gap-2.5 rounded-lg border border-slate-800/80 bg-[#0b1120] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-100">
                        {mem.title}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="capitalize text-cyan-300">
                          {mem.provenance.replace('_', ' ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          {mem.approved ? 'Approved' : 'Unverified Summary'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          {new Date(mem.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {mem.provenance === 'system_summary' && (
                        <button
                          type="button"
                          onClick={() => handleToggleApprove(mem)}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200 whitespace-nowrap shrink-0"
                        >
                          <Check className="h-3 w-3" />
                          <span>{mem.approved ? 'Revoke' : 'Approve'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(mem.id)}
                        aria-label={`Delete ${mem.title}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-300">{mem.content}</p>

                  {mem.tags.length > 0 && (
                    <div className="text-xs text-slate-400">
                      Tags: {mem.tags.join(' · ')}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
