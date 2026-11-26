import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BrainCircuit,
  Code2,
  Compass,
  FlaskConical,
  FolderKanban,
  History,
  Home,
  Menu,
  MessageSquare,
  Settings,
  X,
} from 'lucide-react';
import type {
  BootstrapPayload,
  ChatAttachment,
  Citation,
  Conversation,
  NavSection,
  OrbState,
  PersonalityConfig,
  UserProfile,
  VoiceConfig,
} from './types/aether';
import { aetherApi } from './lib/api';
import { voiceController } from './lib/voice';
import { HomeView } from './components/views/HomeView';
import { ConversationsView } from './components/views/ConversationsView';
import { MemoryView } from './components/views/MemoryView';
import { ResearchView } from './components/views/ResearchView';
import { CodeLabView } from './components/views/CodeLabView';
import { ObservatoryView } from './components/views/ObservatoryView';
import { ProjectsView } from './components/views/ProjectsView';
import { HistoryView } from './components/views/HistoryView';
import { SettingsView } from './components/views/SettingsView';

class AetherErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AETHER UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#060913] p-8 text-center">
          <h1 className="font-display text-xl font-semibold text-white">
            Observatory Recovery Mode
          </h1>
          <p className="max-w-md text-sm text-slate-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            Reload Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
  { id: 'memory', label: 'Memory Universe', icon: BrainCircuit },
  { id: 'research', label: 'Research Lab', icon: FlaskConical },
  { id: 'codelab', label: 'Code Lab', icon: Code2 },
  { id: 'observatory', label: 'Knowledge Observatory', icon: Compass },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'history', label: 'AETHER History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function AetherAppShell() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [section, setSection] = useState<NavSection>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');

  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingStatus, setStreamingStatus] = useState('');
  const [streamingCitations, setStreamingCitations] = useState<Citation[]>([]);
  const streamAbortRef = useRef<AbortController | null>(null);

  const [voiceDraft, setVoiceDraft] = useState('');
  const usedVoiceThisTurnRef = useRef(false);

  const loadBootstrap = useCallback(async () => {
    try {
      setLoadError(null);
      const payload = await aetherApi.bootstrap();
      setData(payload);
      setActiveConversationId((prev) => prev ?? payload.conversations[0]?.id ?? null);
      setSelectedModel(payload.health.activeModelDefault || 'gemini-4-hydrogen');
      if (!payload.health.geminiConfigured) {
        setOrbState('error');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach AETHER backend.');
      setOrbState('offline');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
    return () => {
      voiceController.stopSpeaking();
      voiceController.stopListening();
    };
  }, [loadBootstrap]);

  const refreshSystemAndRecommendations = useCallback(async () => {
    const [recs, h] = await Promise.all([aetherApi.getRecommendations(), aetherApi.health()]);
    setData((prev) =>
      prev
        ? {
            ...prev,
            recommendations: recs.recommendations,
            health: h,
          }
        : prev,
    );
  }, []);

  const handleStopSpeaking = useCallback(() => {
    voiceController.stopSpeaking();
    setAudioLevel(0);
    setOrbState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  const handleSpeakText = useCallback(
    (text: string, overrideConfig?: VoiceConfig) => {
      if (!data) return;
      const cfg = overrideConfig ?? data.voiceConfig;
      voiceController.speak(text, cfg, {
        onStart: () => setOrbState('speaking'),
        onAmplitude: (lvl) => setAudioLevel(lvl),
        onEnd: () => {
          setAudioLevel(0);
          setOrbState('idle');
        },
        onError: (msg) => setGlobalError(msg),
      });
    },
    [data],
  );

  const handleSendMessage = useCallback(
    async (opts: {
      conversationId: string;
      message: string;
      model: string;
      language: 'en' | 'bn' | 'bilingual';
      projectId: string | null;
      useWebSearch: boolean;
      attachments: ChatAttachment[];
      editMessageId?: string;
      regenerateFromMessageId?: string;
    }) => {
      if (isStreaming) return;
      setGlobalError(null);
      setIsStreaming(true);
      setStreamingText('');
      setStreamingStatus('Retrieving provenance memory...');
      setStreamingCitations([]);
      setOrbState('retrieving');

      const controller = new AbortController();
      streamAbortRef.current = controller;

      let accumulated = '';
      try {
        await aetherApi.streamChat(
          opts,
          {
            onStatus: (state, detail) => {
              setOrbState(state);
              setStreamingStatus(detail);
            },
            onCitations: (citations) => {
              setStreamingCitations(citations);
            },
            onChunk: (delta) => {
              accumulated += delta;
              setStreamingText(accumulated);
            },
            onDone: (result) => {
              setData((prev) => {
                if (!prev) return prev;
                const exists = prev.conversations.some((c) => c.id === result.conversation.id);
                const nextConvs = exists
                  ? prev.conversations.map((c) =>
                      c.id === result.conversation.id ? result.conversation : c,
                    )
                  : [result.conversation, ...prev.conversations];
                return { ...prev, conversations: nextConvs };
              });
              setActiveConversationId(result.conversation.id);
              setIsStreaming(false);
              setStreamingText('');
              setStreamingStatus('');
              setOrbState('idle');

              if (
                data &&
                (data.voiceConfig.autoSpeakResponses || usedVoiceThisTurnRef.current)
              ) {
                usedVoiceThisTurnRef.current = false;
                handleSpeakText(result.assistantMessage.content);
              }
            },
            onError: (msg) => {
              setGlobalError(msg);
              setOrbState('error');
              setIsStreaming(false);
            },
          },
          controller.signal,
        );
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setGlobalError(err instanceof Error ? err.message : 'Streaming failed.');
          setOrbState('error');
        } else {
          setOrbState('idle');
        }
        setIsStreaming(false);
      } finally {
        streamAbortRef.current = null;
      }
    },
    [data, handleSpeakText, isStreaming],
  );

  const handleSendQuickPrompt = useCallback(
    async (text: string) => {
      if (!data) return;
      const res = await aetherApi.createConversation({
        title: text.slice(0, 56),
        projectId: data.userProfile.activeProjectId,
        language: data.userProfile.preferredLanguage,
        model: selectedModel,
      });
      setData((prev) =>
        prev ? { ...prev, conversations: [res.conversation, ...prev.conversations] } : prev,
      );
      setActiveConversationId(res.conversation.id);
      setSection('conversations');
      await handleSendMessage({
        conversationId: res.conversation.id,
        message: text,
        model: selectedModel,
        language: data.userProfile.preferredLanguage,
        projectId: data.userProfile.activeProjectId,
        useWebSearch: false,
        attachments: [],
      });
    },
    [data, handleSendMessage, selectedModel],
  );

  const handleToggleVoiceInput = useCallback(() => {
    if (!data) return;
    if (orbState === 'listening') {
      voiceController.stopListening();
      setAudioLevel(0);
      setOrbState('idle');
      return;
    }

    if (orbState === 'speaking') {
      if (data.voiceConfig.interruptionBehavior === 'ignore') return;
      voiceController.stopSpeaking();
    }

    setGlobalError(null);
    setOrbState('listening');
    voiceController.startListening(data.voiceConfig.language, {
      onInterim: (t) => setVoiceDraft(t),
      onAmplitude: (lvl) => setAudioLevel(lvl),
      onFinal: (finalText) => {
        usedVoiceThisTurnRef.current = true;
        if (section === 'home') {
          handleSendQuickPrompt(finalText);
        } else {
          setVoiceDraft(finalText);
          setSection('conversations');
        }
      },
      onEnd: () => {
        setAudioLevel(0);
        setOrbState((prev) => (prev === 'listening' ? 'idle' : prev));
      },
      onError: (msg) => {
        setGlobalError(msg);
        setOrbState('error');
      },
    });
  }, [data, handleSendQuickPrompt, orbState, section]);

  const handleCreateConversation = async () => {
    if (!data) return;
    const res = await aetherApi.createConversation({
      projectId: data.userProfile.activeProjectId,
      language: data.userProfile.preferredLanguage,
      model: selectedModel,
    });
    setData((prev) =>
      prev ? { ...prev, conversations: [res.conversation, ...prev.conversations] } : prev,
    );
    setActiveConversationId(res.conversation.id);
  };

  const handleDeleteConversation = async (id: string) => {
    await aetherApi.deleteConversation(id);
    setData((prev) => {
      if (!prev) return prev;
      const remaining = prev.conversations.filter((c) => c.id !== id);
      if (activeConversationId === id) {
        setActiveConversationId(remaining[0]?.id ?? null);
      }
      return { ...prev, conversations: remaining };
    });
  };

  const handleUpdateConversationMeta = async (
    id: string,
    patch: Partial<Pick<Conversation, 'title' | 'projectId' | 'language' | 'model'>>,
  ) => {
    const res = await aetherApi.updateConversation(id, patch);
    setData((prev) =>
      prev
        ? {
            ...prev,
            conversations: prev.conversations.map((c) =>
              c.id === id ? res.conversation : c,
            ),
          }
        : prev,
    );
  };

  const handleRefreshGreeting = async () => {
    const res = await aetherApi.refreshGreeting();
    setData((prev) =>
      prev
        ? { ...prev, greeting: res.greeting, recommendations: res.recommendations }
        : prev,
    );
  };

  const handleCompleteRoutine = async (taskId: string) => {
    const res = await aetherApi.updateRoutine(taskId, { toggleCompleteToday: true });
    setData((prev) =>
      prev
        ? {
            ...prev,
            routines: prev.routines.map((r) => (r.id === taskId ? res.routine : r)),
            recommendations: res.recommendations,
            systemHistory: res.systemHistory,
          }
        : prev,
    );
  };

  const handleSaveProfile = async (patch: Partial<UserProfile>) => {
    const res = await aetherApi.updateProfile(patch);
    setData((prev) =>
      prev
        ? {
            ...prev,
            userProfile: res.userProfile,
            greeting: res.greeting,
            recommendations: res.recommendations,
            systemHistory: res.systemHistory,
          }
        : prev,
    );
  };

  const handleSavePersonality = async (patch: Partial<PersonalityConfig>) => {
    const res = await aetherApi.updatePersonality(patch);
    setData((prev) =>
      prev
        ? { ...prev, personality: res.personality, systemHistory: res.systemHistory }
        : prev,
    );
  };

  const handleSaveVoice = async (patch: Partial<VoiceConfig>) => {
    const res = await aetherApi.updateVoice(patch);
    setData((prev) =>
      prev ? { ...prev, voiceConfig: res.voiceConfig, systemHistory: res.systemHistory } : prev,
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060913] text-sm text-slate-400">
        Calibrating AETHER Observatory...
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#060913] p-6 text-center">
        <h1 className="font-display text-xl font-semibold text-white">
          Unable to Connect to AETHER Backend
        </h1>
        <p className="max-w-md text-sm text-slate-400">{loadError}</p>
        <button
          type="button"
          onClick={loadBootstrap}
          className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#060913] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[#080d1a] md:flex">
        <div className="flex flex-col gap-6 p-5">
          <button
            type="button"
            onClick={() => setSection('home')}
            className="flex items-center gap-3 text-left"
          >
            <img
              src={data.identity.avatarUrl}
              alt="AETHER emblem"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg border border-slate-700 object-cover"
            />
            <div>
              <span className="font-display block text-base font-semibold tracking-tight text-white">
                {data.identity.name}
              </span>
              <span className="block text-[11px] text-slate-400">Personal Intelligence</span>
            </div>
          </button>

          <nav aria-label="Primary Navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-800/75 font-medium text-cyan-200'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-400' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-800/80 p-4 text-xs text-slate-400">
          <div className="flex items-center justify-between">
            <span>State</span>
            <span className="font-mono capitalize text-cyan-300">{orbState}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span>Memories</span>
            <span className="font-mono tabular-nums text-slate-300">
              {data.memories.length}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col gap-6 border-r border-slate-800 bg-[#080d1a] p-5">
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-semibold text-white">AETHER</span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${
                      active ? 'bg-slate-800 text-cyan-200' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Region */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean 3-Zone Top Bar */}
        <header className="flex h-14 items-center justify-between gap-8 border-b border-slate-800/80 bg-[#080d1a] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded p-1.5 text-slate-300 hover:bg-slate-800 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-display text-sm font-semibold text-slate-100 whitespace-nowrap shrink-0">
              {NAV_ITEMS.find((n) => n.id === section)?.label ?? 'AETHER'}
            </span>
          </div>

          <div className="hidden items-center gap-6 text-xs text-slate-400 sm:flex">
            <span className="whitespace-nowrap shrink-0">
              Model: <span className="font-mono text-slate-200">{selectedModel}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Activity className="h-3.5 w-3.5 text-cyan-400" />
              <span className="font-mono capitalize text-slate-200">{orbState}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSection('conversations')}
            className="rounded-md border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0"
          >
            Open Chat
          </button>
        </header>

        {globalError && (
          <div className="flex items-center justify-between gap-4 border-b border-amber-500/30 bg-amber-950/30 px-6 py-2.5 text-xs text-amber-200">
            <span>{globalError}</span>
            <button
              type="button"
              onClick={() => {
                setGlobalError(null);
                setOrbState('idle');
              }}
              className="text-amber-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto">
          {section === 'home' && (
            <HomeView
              identity={data.identity}
              userProfile={data.userProfile}
              greeting={data.greeting}
              recommendations={data.recommendations}
              conversations={data.conversations}
              projects={data.projects}
              health={data.health}
              orbState={orbState}
              audioLevel={audioLevel}
              selectedModel={selectedModel}
              onModelChange={setSelectedModel}
              onRefreshGreeting={handleRefreshGreeting}
              onSendQuickPrompt={handleSendQuickPrompt}
              onToggleVoiceInput={handleToggleVoiceInput}
              onSpeakGreeting={() => handleSpeakText(data.greeting.text)}
              onStopSpeaking={handleStopSpeaking}
              onNavigate={setSection}
              onOpenConversation={(id) => {
                setActiveConversationId(id);
                setSection('conversations');
              }}
              onCompleteRoutine={handleCompleteRoutine}
            />
          )}

          {section === 'conversations' && (
            <ConversationsView
              identity={data.identity}
              conversations={data.conversations}
              activeConversationId={activeConversationId}
              projects={data.projects}
              selectedModel={selectedModel}
              preferredLanguage={data.userProfile.preferredLanguage}
              orbState={orbState}
              streamingText={streamingText}
              streamingStatus={streamingStatus}
              streamingCitations={streamingCitations}
              isStreaming={isStreaming}
              onSelectConversation={setActiveConversationId}
              onCreateConversation={handleCreateConversation}
              onDeleteConversation={handleDeleteConversation}
              onUpdateConversationMeta={handleUpdateConversationMeta}
              onSendMessage={handleSendMessage}
              onAbortStream={() => streamAbortRef.current?.abort()}
              onToggleVoiceInput={handleToggleVoiceInput}
              onSpeakText={(t) => handleSpeakText(t)}
              onStopSpeaking={handleStopSpeaking}
              voiceDraft={voiceDraft}
              onClearVoiceDraft={() => setVoiceDraft('')}
            />
          )}

          {section === 'memory' && (
            <MemoryView
              memories={data.memories}
              onMemoriesChange={(memories) => setData((prev) => (prev ? { ...prev, memories } : prev))}
              onSystemHistoryRefresh={refreshSystemAndRecommendations}
            />
          )}

          {section === 'research' && (
            <ResearchView
              identity={data.identity}
              selectedModel={selectedModel}
              onSaveToMemory={(mem) =>
                setData((prev) => (prev ? { ...prev, memories: [mem, ...prev.memories] } : prev))
              }
              onSystemHistoryRefresh={refreshSystemAndRecommendations}
            />
          )}

          {section === 'codelab' && (
            <CodeLabView
              identity={data.identity}
              projects={data.projects}
              activeProjectId={data.userProfile.activeProjectId}
              selectedModel={selectedModel}
              onProjectUpdated={(proj) =>
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        projects: prev.projects.map((p) => (p.id === proj.id ? proj : p)),
                      }
                    : prev,
                )
              }
              onSystemHistoryRefresh={refreshSystemAndRecommendations}
            />
          )}

          {section === 'observatory' && (
            <ObservatoryView
              identity={data.identity}
              memories={data.memories}
              projects={data.projects}
              health={data.health}
              onHealthUpdated={(health) => setData((prev) => (prev ? { ...prev, health } : prev))}
            />
          )}

          {section === 'projects' && (
            <ProjectsView
              projects={data.projects}
              activeProjectId={data.userProfile.activeProjectId}
              routines={data.routines}
              onProjectsChange={(projects) => setData((prev) => (prev ? { ...prev, projects } : prev))}
              onSetActiveProject={async (projectId) => {
                await handleSaveProfile({ activeProjectId: projectId });
              }}
              onRoutinesChange={(routines) => setData((prev) => (prev ? { ...prev, routines } : prev))}
              onRecommendationsUpdated={refreshSystemAndRecommendations}
            />
          )}

          {section === 'history' && (
            <HistoryView
              identity={data.identity}
              fictionalOrigin={data.fictionalOrigin}
              aetherFamilyDays={data.aetherFamilyDays}
              systemHistory={data.systemHistory}
              conversations={data.conversations}
              memories={data.memories}
              onOpenConversation={(id) => {
                setActiveConversationId(id);
                setSection('conversations');
              }}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              identity={data.identity}
              userProfile={data.userProfile}
              personality={data.personality}
              voiceConfig={data.voiceConfig}
              health={data.health}
              onSaveProfile={handleSaveProfile}
              onSavePersonality={handleSavePersonality}
              onSaveVoice={handleSaveVoice}
              onTestVoice={(sample, cfg) => handleSpeakText(sample, cfg)}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AetherErrorBoundary>
      <AetherAppShell />
    </AetherErrorBoundary>
  );
}
