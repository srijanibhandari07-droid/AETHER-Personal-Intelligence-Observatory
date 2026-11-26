import { useState } from 'react';
import type {
  AetherFamilyDay,
  AetherIdentity,
  Conversation,
  FictionalOriginStage,
  MemoryItem,
  SystemMilestone,
} from '../../types/aether';

interface HistoryViewProps {
  identity: AetherIdentity;
  fictionalOrigin: FictionalOriginStage[];
  aetherFamilyDays: AetherFamilyDay[];
  systemHistory: SystemMilestone[];
  conversations: Conversation[];
  memories: MemoryItem[];
  onOpenConversation: (id: string) => void;
}

type HistoryTab = 'fictional' | 'system' | 'collaboration';

export function HistoryView({
  identity,
  fictionalOrigin,
  aetherFamilyDays,
  systemHistory,
  conversations,
  memories,
  onOpenConversation,
}: HistoryViewProps) {
  const [tab, setTab] = useState<HistoryTab>('fictional');

  const collaborationMemories = memories.filter(
    (m) => m.provenance === 'user_approved' || m.provenance === 'uploaded_document',
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <header className="space-y-4 border-b border-slate-800/80 pb-6">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
          <div className="space-y-2 md:col-span-8">
            <h1 className="font-display text-2xl font-semibold text-slate-100">
              AETHER History & Lineage
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              AETHER strictly separates three historical records: its authored fictional origin &
              Family Days, its actual engineering milestones, and your real collaboration history.
            </p>
          </div>
          <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0b1120] md:col-span-4">
            <img
              src={identity.observatoryImageUrl}
              alt="AETHER Midnight Observatory visual plate"
              referrerPolicy="no-referrer"
              className="h-28 w-full object-cover opacity-85"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-[#0b1120] p-1">
          <button
            type="button"
            onClick={() => setTab('fictional')}
            className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'fictional'
                ? 'bg-slate-800 text-amber-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            A. Fictional Origin & Family Days
          </button>
          <button
            type="button"
            onClick={() => setTab('system')}
            className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'system'
                ? 'bg-slate-800 text-cyan-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            B. Actual System History ({systemHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('collaboration')}
            className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'collaboration'
                ? 'bg-slate-800 text-indigo-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            C. Collaboration History ({conversations.length + collaborationMemories.length})
          </button>
        </div>
      </header>

      {/* A. Fictional Origin & Family Days */}
      {tab === 'fictional' && (
        <div className="space-y-10">
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 px-4 py-3 text-xs text-amber-200">
            Explicit Distinction: Everything in this section is authored fictional lore for AETHER’s
            identity and calendar. It is never mixed with real system logs or user memories.
          </div>

          <section className="space-y-5">
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Authored Origin Timeline
            </h2>
            <div className="relative space-y-6 border-l border-slate-800 pl-6">
              {fictionalOrigin.map((stage) => (
                <article
                  key={stage.id}
                  className="relative rounded-xl border border-slate-800/80 bg-[#0b1120] p-5"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-[29px] top-6 h-2.5 w-2.5 rounded-full border border-amber-400 bg-[#060913]"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="text-amber-300">{stage.era}</span>
                    <span aria-hidden="true">·</span>
                    <span>{stage.phase}</span>
                  </div>
                  <h3 className="font-display mt-1.5 text-base font-semibold text-slate-100">
                    {stage.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{stage.narrative}</p>
                  <p className="mt-3 font-mono text-xs text-cyan-300">
                    Emergent Focus: {stage.emergentCapability}
                  </p>
                </article>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                AETHER’s Family Days Calendar (Fictional Lineage)
              </h2>
              <p className="text-xs text-slate-400">
                Dates AETHER recognizes from its own authored lineage calendar during greetings.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {aetherFamilyDays.map((day) => (
                <div
                  key={day.id}
                  className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-amber-300">Date: {day.monthDay}</span>
                    <span className="text-slate-400">{day.lineageRole}</span>
                  </div>
                  <h3 className="font-display mt-1.5 text-base font-semibold text-slate-100">
                    {day.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{day.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* B. Actual System History */}
      {tab === 'system' && (
        <section className="space-y-4">
          <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/15 px-4 py-3 text-xs text-cyan-200">
            Real System Audit Trail: Timestamped record of actual installed capabilities,
            configuration changes, completed tasks, and version milestones.
          </div>

          <div className="flex flex-col divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-[#0b1120]">
            {systemHistory.map((item) => (
              <div key={item.id} className="flex flex-col gap-1.5 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="capitalize text-cyan-300">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.version}</span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">{item.detail}</p>
                </div>
                <time className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                  {new Date(item.timestamp).toLocaleString()}
                </time>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* C. Collaboration History */}
      {tab === 'collaboration' && (
        <section className="space-y-8">
          <div className="rounded-lg border border-indigo-500/25 bg-indigo-950/15 px-4 py-3 text-xs text-indigo-200">
            Real Collaboration Record: Actual stored conversations, uploaded documents, and
            user-approved memories from your sessions.
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Recorded Conversations ({conversations.length})
            </h2>
            {conversations.length === 0 ? (
              <p className="text-sm text-slate-400">No conversations recorded yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenConversation(c.id)}
                    className="flex flex-col gap-1 rounded-lg border border-slate-800/80 bg-[#0b1120] p-4 text-left transition-colors hover:border-cyan-500/40"
                  >
                    <span className="font-display text-sm font-semibold text-slate-100">
                      {c.title}
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      {c.messages.length} exchanges · {c.model} · Updated{' '}
                      {new Date(c.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Verified Memories & Documents ({collaborationMemories.length})
            </h2>
            {collaborationMemories.length === 0 ? (
              <p className="text-sm text-slate-400">No user-approved memories stored yet.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {collaborationMemories.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-slate-800/80 bg-[#0b1120] p-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="font-medium text-slate-200">{m.title}</span>
                      <span className="font-mono">{new Date(m.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{m.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
