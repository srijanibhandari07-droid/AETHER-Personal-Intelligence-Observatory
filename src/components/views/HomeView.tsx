import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Compass,
  FlaskConical,
  Code2,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  ActionRecommendation,
  AetherIdentity,
  Conversation,
  GreetingPayload,
  HealthStatus,
  NavSection,
  OrbState,
  ProjectItem,
  UserProfile,
} from '../../types/aether';
import { AetherOrb } from '../AetherOrb';

interface HomeViewProps {
  identity: AetherIdentity;
  userProfile: UserProfile;
  greeting: GreetingPayload;
  recommendations: ActionRecommendation[];
  conversations: Conversation[];
  projects: ProjectItem[];
  health: HealthStatus;
  orbState: OrbState;
  audioLevel: number;
  selectedModel: string;
  onModelChange: (modelId: string) => void;
  onRefreshGreeting: () => Promise<void>;
  onSendQuickPrompt: (text: string) => Promise<void>;
  onToggleVoiceInput: () => void;
  onSpeakGreeting: () => void;
  onStopSpeaking: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenConversation: (conversationId: string) => void;
  onCompleteRoutine: (taskId: string) => Promise<void>;
}

export function HomeView({
  identity,
  userProfile,
  greeting,
  recommendations,
  conversations,
  projects,
  health,
  orbState,
  audioLevel,
  selectedModel,
  onModelChange,
  onRefreshGreeting,
  onSendQuickPrompt,
  onToggleVoiceInput,
  onSpeakGreeting,
  onStopSpeaking,
  onNavigate,
  onOpenConversation,
  onCompleteRoutine,
}: HomeViewProps) {
  const [quickInput, setQuickInput] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    setQuickInput('');
    await onSendQuickPrompt(trimmed);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshGreeting();
    } finally {
      setRefreshing(false);
    }
  };

  const activeProjects = projects.filter((p) => p.status === 'active');
  const recentConversations = conversations.slice(0, 4);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:px-8">
      {/* Hero Observatory Stage: Central Presence + Greeting + Quick Prompt */}
      <section className="grid grid-cols-1 items-center gap-10 rounded-xl border border-slate-800/80 bg-[#0b1120] p-6 sm:p-10 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-center lg:col-span-5">
          <AetherOrb
            state={orbState}
            audioLevel={audioLevel}
            size="hero"
            onInteract={onToggleVoiceInput}
          />
          <div className="mt-4 flex items-center gap-3 text-xs text-slate-400">
            <span>{identity.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{greeting.localTimeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{greeting.timeOfDay} Window</span>
          </div>
        </div>

        <div className="flex flex-col gap-5 lg:col-span-7">
          {greeting.occasions.length > 0 && (
            <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/20 px-4 py-3 text-sm text-cyan-100">
              {greeting.occasions.map((occ) => (
                <div key={occ.title} className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 font-medium text-cyan-200">
                    <Calendar className="h-4 w-4 shrink-0 text-cyan-400" />
                    <span>{occ.title}</span>
                    {occ.isFictional && (
                      <span className="text-xs font-normal text-slate-400">
                        · AETHER Fictional Lineage
                      </span>
                    )}
                  </div>
                  <p className="pl-6 text-xs text-slate-300">{occ.detail}</p>
                </div>
              ))}
            </div>
          )}

          {greeting.enabled ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium tracking-wide text-slate-400">
                  {greeting.isFirstLaunch ? 'First Session Initialization' : 'Session Briefing'}
                </span>
                <div className="flex items-center gap-2">
                  {orbState === 'speaking' ? (
                    <button
                      type="button"
                      onClick={onStopSpeaking}
                      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-amber-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Square className="h-3 w-3" />
                      <span>Interrupt</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSpeakGreeting}
                      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Speak</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              <h1 className="font-display whitespace-pre-line text-xl leading-relaxed font-semibold text-slate-100 sm:text-2xl">
                {greeting.text}
              </h1>

              {!userProfile.birthday && (
                <p className="text-xs text-slate-400">
                  Tip: Set your birthday, family dates, and daily focus hours in{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="text-cyan-300 underline decoration-cyan-500/40 underline-offset-4 hover:text-cyan-200"
                  >
                    Settings
                  </button>{' '}
                  for personalized birthday greetings and daily cadence scheduling.
                </p>
              )}
            </div>
          ) : (
            <div>
              <h1 className="font-display text-2xl font-semibold text-slate-100">
                AETHER Observatory Workspace
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Greetings are disabled in your preferences. Select a model or begin an inquiry below.
              </p>
            </div>
          )}

          {/* Conversation Quick Launcher */}
          <form onSubmit={handleSubmit} className="space-y-3 pt-2">
            <div className="flex flex-col gap-2 rounded-lg border border-slate-700/80 bg-[#060913] p-3 focus-within:border-cyan-500/60">
              <textarea
                rows={2}
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder="Ask AETHER to reason, research, inspect code, or advise on your next step..."
                className="w-full resize-none bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Select AI Model"
                    value={selectedModel}
                    onChange={(e) => onModelChange(e.target.value)}
                    className="rounded-md border border-slate-800 bg-[#0b1120] px-2.5 py-1.5 font-mono text-xs text-slate-300 focus:border-cyan-500 focus:outline-none"
                  >
                    {identity.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={onToggleVoiceInput}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      orbState === 'listening'
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-[#0b1120] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {orbState === 'listening' ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" />
                        <span>Stop Voice</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        <span>Voice</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!quickInput.trim()}
                  className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <span>Explore</span>
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </form>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('research')}
              className="inline-flex items-center gap-2 rounded-md border border-slate-800 bg-[#060913] px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white whitespace-nowrap shrink-0"
            >
              <FlaskConical className="h-3.5 w-3.5 text-cyan-400" />
              <span>Open Research Lab</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('codelab')}
              className="inline-flex items-center gap-2 rounded-md border border-slate-800 bg-[#060913] px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white whitespace-nowrap shrink-0"
            >
              <Code2 className="h-3.5 w-3.5 text-indigo-400" />
              <span>Open Code Lab</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="inline-flex items-center gap-2 rounded-md border border-slate-800 bg-[#060913] px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white whitespace-nowrap shrink-0"
            >
              <Compass className="h-3.5 w-3.5 text-violet-400" />
              <span>Memory Universe</span>
            </button>
          </div>
        </div>
      </section>

      {/* Proactive Daily Guidance: What You Should Do When */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-800/80 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Recommended Actions for Your {greeting.timeOfDay} Window
            </h2>
            <p className="text-xs text-slate-400">
              Computed from your daily rhythm, active project milestones, special dates, and recent sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
          >
            <span>Manage Schedule & Projects</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {recommendations.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between gap-4 rounded-lg border border-slate-800/80 bg-[#0b1120] p-5"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="capitalize text-cyan-300">{rec.timeWindow}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{rec.sourceType.replace('_', ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{rec.urgency}</span>
                </div>
                <h3 className="font-display text-base font-semibold text-slate-100">
                  {rec.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">{rec.reason}</p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800/70 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    if (rec.conversationId) {
                      onOpenConversation(rec.conversationId);
                    } else {
                      onNavigate(rec.targetSection);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
                >
                  <span>Open Workspace</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {rec.taskId && (
                  <button
                    type="button"
                    onClick={() => onCompleteRoutine(rec.taskId!)}
                    className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Done Today</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom 3-Column Overview: Recent Conversations, Active Projects, Real Connectivity */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Conversations */}
        <div className="flex flex-col gap-4 rounded-lg border border-slate-800/80 bg-[#0b1120] p-5">
          <div className="flex items-center justify-between border-b border-slate-800/70 pb-3">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Recent Conversations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('conversations')}
              className="text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              View All
            </button>
          </div>
          {recentConversations.length === 0 ? (
            <p className="text-sm text-slate-400">
              No conversations recorded yet. Start one above or in Conversations.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-slate-800/70">
              {recentConversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenConversation(c.id)}
                  className="flex flex-col gap-1 py-2.5 text-left transition-colors hover:text-cyan-200"
                >
                  <span className="truncate text-sm font-medium text-slate-200">{c.title}</span>
                  <span className="font-mono text-xs text-slate-400">
                    {c.messages.length} msgs · {new Date(c.updatedAt).toLocaleDateString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Projects */}
        <div className="flex flex-col gap-4 rounded-lg border border-slate-800/80 bg-[#0b1120] p-5">
          <div className="flex items-center justify-between border-b border-slate-800/70 pb-3">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Active Projects
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              Manage
            </button>
          </div>
          {activeProjects.length === 0 ? (
            <p className="text-sm text-slate-400">No active projects right now.</p>
          ) : (
            <div className="flex flex-col divide-y divide-slate-800/70">
              {activeProjects.slice(0, 3).map((p) => (
                <div key={p.id} className="flex flex-col gap-1 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-slate-200">{p.title}</span>
                    <span className="text-xs text-slate-400">{p.domain}</span>
                  </div>
                  <p className="text-xs text-slate-400">Next: {p.nextMilestone}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Real System & Model Connectivity */}
        <div className="flex flex-col gap-4 rounded-lg border border-slate-800/80 bg-[#0b1120] p-5">
          <div className="flex items-center justify-between border-b border-slate-800/70 pb-3">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              System Connectivity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('observatory')}
              className="text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              Diagnostics
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-y-3 text-xs">
            <dt className="text-slate-400">Backend Engine</dt>
            <dd className="text-right font-mono text-emerald-400">
              {health.ok ? '● Operational' : '✖ Unreachable'}
            </dd>
            <dt className="text-slate-400">Gemini Router</dt>
            <dd
              className={`text-right font-mono ${
                health.geminiConfigured ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {health.geminiConfigured ? '● Connected' : '▲ Key Missing'}
            </dd>
            <dt className="text-slate-400">RAG Vector Index</dt>
            <dd className="text-right font-mono tabular-nums text-slate-200">
              {health.vectorIndexedCount} / {health.totalMemories} indexed
            </dd>
            <dt className="text-slate-400">Active Model</dt>
            <dd className="text-right font-mono text-cyan-300">{selectedModel}</dd>
          </dl>
        </div>
      </section>
    </div>
  );
}
