import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Globe,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AetherIdentity,
  ChatAttachment,
  ChatMessage,
  Citation,
  Conversation,
  OrbState,
  ProjectItem,
} from '../../types/aether';
import { aetherApi } from '../../lib/api';
import { MarkdownView } from '../MarkdownView';

interface ConversationsViewProps {
  identity: AetherIdentity;
  conversations: Conversation[];
  activeConversationId: string | null;
  projects: ProjectItem[];
  selectedModel: string;
  preferredLanguage: 'en' | 'bn' | 'bilingual';
  orbState: OrbState;
  streamingText: string;
  streamingStatus: string;
  streamingCitations: Citation[];
  isStreaming: boolean;
  onSelectConversation: (id: string) => void;
  onCreateConversation: () => Promise<void>;
  onDeleteConversation: (id: string) => Promise<void>;
  onUpdateConversationMeta: (
    id: string,
    patch: Partial<Pick<Conversation, 'title' | 'projectId' | 'language' | 'model'>>,
  ) => Promise<void>;
  onSendMessage: (opts: {
    conversationId: string;
    message: string;
    model: string;
    language: 'en' | 'bn' | 'bilingual';
    projectId: string | null;
    useWebSearch: boolean;
    attachments: ChatAttachment[];
    editMessageId?: string;
    regenerateFromMessageId?: string;
  }) => Promise<void>;
  onAbortStream: () => void;
  onToggleVoiceInput: () => void;
  onSpeakText: (text: string) => void;
  onStopSpeaking: () => void;
  voiceDraft: string;
  onClearVoiceDraft: () => void;
}

export function ConversationsView({
  identity,
  conversations,
  activeConversationId,
  projects,
  selectedModel,
  preferredLanguage,
  orbState,
  streamingText,
  streamingStatus,
  streamingCitations,
  isStreaming,
  onSelectConversation,
  onCreateConversation,
  onDeleteConversation,
  onUpdateConversationMeta,
  onSendMessage,
  onAbortStream,
  onToggleVoiceInput,
  onSpeakText,
  onStopSpeaking,
  voiceDraft,
  onClearVoiceDraft,
}: ConversationsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Conversation[] | null>(null);
  const [input, setInput] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0] ?? null;

  useEffect(() => {
    if (voiceDraft) {
      setInput((prev) => (prev ? `${prev} ${voiceDraft}` : voiceDraft));
      onClearVoiceDraft();
    }
  }, [voiceDraft, onClearVoiceDraft]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length, streamingText]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await aetherApi.searchConversations(q);
        if (!cancelled) setSearchResults(res.results);
      } catch {
        // ignore transient search error
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const displayedList = searchResults ?? conversations;
  const activeModel = activeConversation?.model ?? selectedModel;
  const activeLanguage = activeConversation?.language ?? preferredLanguage;

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 4);
    const loaded: ChatAttachment[] = [];
    for (const f of files) {
      try {
        const content = await f.text();
        loaded.push({
          id: `${Date.now()}-${f.name}`,
          name: f.name,
          mimeType: f.type || 'text/plain',
          content: content.slice(0, 20000),
          size: f.size,
        });
      } catch {
        // ignore unreadable binary
      }
    }
    setAttachments((prev) => [...prev, ...loaded].slice(0, 4));
    e.target.value = '';
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    let convId = activeConversation?.id ?? '';
    if (!convId) {
      await onCreateConversation();
      return;
    }

    const toSendAttachments = [...attachments];
    setInput('');
    setAttachments([]);

    await onSendMessage({
      conversationId: convId,
      message: trimmed,
      model: activeModel,
      language: activeLanguage,
      projectId: activeConversation?.projectId ?? null,
      useWebSearch,
      attachments: toSendAttachments,
    });
  };

  const handleSaveEdit = async (msg: ChatMessage) => {
    if (!activeConversation || !editDraft.trim() || isStreaming) return;
    const text = editDraft.trim();
    setEditingId(null);
    setEditDraft('');
    await onSendMessage({
      conversationId: activeConversation.id,
      message: text,
      model: activeModel,
      language: activeLanguage,
      projectId: activeConversation.projectId,
      useWebSearch,
      attachments: [],
      editMessageId: msg.id,
    });
  };

  const handleRegenerate = async (msg: ChatMessage) => {
    if (!activeConversation || isStreaming) return;
    await onSendMessage({
      conversationId: activeConversation.id,
      message: '',
      model: activeModel,
      language: activeLanguage,
      projectId: activeConversation.projectId,
      useWebSearch,
      attachments: [],
      regenerateFromMessageId: msg.id,
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] w-full flex-col lg:flex-row">
      {/* Left Conversation History & Search Rail */}
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-800/80 bg-[#080d1a] lg:w-72 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 p-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-100">Conversations</h2>
          <button
            type="button"
            onClick={onCreateConversation}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500/15 px-2.5 py-1.5 text-xs font-medium text-cyan-200 transition-colors hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="border-b border-slate-800/70 p-3">
          <div className="flex items-center gap-2 rounded-md border border-slate-800 bg-[#060913] px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full bg-transparent text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex max-h-44 flex-col divide-y divide-slate-800/50 overflow-y-auto lg:max-h-none lg:flex-1">
          {displayedList.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">
              {searchQuery ? 'No matching conversations found.' : 'No conversations yet.'}
            </p>
          ) : (
            displayedList.map((conv) => {
              const isSelected = activeConversation?.id === conv.id;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-2 px-3.5 py-3 transition-colors ${
                    isSelected ? 'bg-slate-800/50 text-white' : 'text-slate-300 hover:bg-slate-900/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
                  >
                    <span className="truncate text-sm font-medium">{conv.title}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {conv.messages.length} msgs · {new Date(conv.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${conv.title}`}
                    onClick={() => onDeleteConversation(conv.id)}
                    className="rounded p-1 text-slate-500 opacity-0 transition-opacity hover:bg-slate-800 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Conversation Canvas */}
      <div className="flex min-h-0 flex-1 flex-col bg-[#060913]">
        {activeConversation ? (
          <>
            {/* Conversation Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0b1120] px-4 py-2.5 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <h1 className="font-display truncate text-sm font-semibold text-slate-100">
                  {activeConversation.title}
                </h1>
                <span className="hidden text-xs text-slate-400 sm:inline">
                  · {activeConversation.messages.length} messages
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Project Context"
                  value={activeConversation.projectId ?? ''}
                  onChange={(e) =>
                    onUpdateConversationMeta(activeConversation.id, {
                      projectId: e.target.value || null,
                    })
                  }
                  className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-1 text-xs text-slate-300 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="">No Project Context</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Project: {p.title}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Conversation Language"
                  value={activeLanguage}
                  onChange={(e) =>
                    onUpdateConversationMeta(activeConversation.id, {
                      language: e.target.value as 'en' | 'bn' | 'bilingual',
                    })
                  }
                  className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-1 text-xs text-slate-300 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="bn">Bengali (বাংলা)</option>
                  <option value="bilingual">Bilingual (EN / BN)</option>
                </select>

                <select
                  aria-label="Conversation Model"
                  value={activeModel}
                  onChange={(e) =>
                    onUpdateConversationMeta(activeConversation.id, { model: e.target.value })
                  }
                  className="rounded-md border border-slate-800 bg-[#060913] px-2.5 py-1 font-mono text-xs text-slate-300 focus:border-cyan-500 focus:outline-none"
                >
                  {identity.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
              <div className="mx-auto flex max-w-3xl flex-col gap-6">
                {activeConversation.messages.length === 0 && !isStreaming && (
                  <div className="rounded-xl border border-slate-800/80 bg-[#0b1120] p-6 text-sm text-slate-300">
                    <p className="font-display text-base font-semibold text-slate-100">
                      Ready for inquiry
                    </p>
                    <p className="mt-1.5 leading-relaxed text-slate-400">
                      This thread inherits your AETHER personality configuration, retrieves relevant
                      provenance-tagged RAG memories automatically, and maintains continuity across
                      both text and voice.
                    </p>
                  </div>
                )}

                {activeConversation.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isEditing = editingId === msg.id;
                  const citationsOpen = Boolean(expandedCitations[msg.id]);

                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col gap-2.5 rounded-xl border p-5 ${
                        isUser
                          ? 'ml-auto w-full max-w-2xl border-slate-700/70 bg-[#10192d]'
                          : 'w-full border-slate-800/80 bg-[#0b1120]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-200">
                            {isUser ? 'You' : 'AETHER'}
                          </span>
                          {!isUser && msg.model && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-slate-400">{msg.model}</span>
                            </>
                          )}
                          {msg.editedAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>edited</span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          {isUser && !isStreaming && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(msg.id);
                                setEditDraft(msg.content);
                              }}
                              title="Edit message"
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {!isUser && !isStreaming && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  orbState === 'speaking'
                                    ? onStopSpeaking()
                                    : onSpeakText(msg.content)
                                }
                                title="Speak response"
                                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
                              >
                                {orbState === 'speaking' ? (
                                  <Square className="h-3.5 w-3.5 text-amber-300" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerate(msg)}
                                title="Regenerate response"
                                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            title="Copy text"
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            {copiedId === msg.id ? (
                              <Check className="h-3.5 w-3.5 text-cyan-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2 pt-1">
                          <textarea
                            rows={3}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            className="w-full rounded-md border border-slate-700 bg-[#060913] p-3 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded px-3 py-1 text-xs text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(msg)}
                              className="rounded bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                            >
                              Save & Re-run
                            </button>
                          </div>
                        </div>
                      ) : isUser ? (
                        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-100">
                          {msg.content}
                        </p>
                      ) : (
                        <MarkdownView content={msg.content} />
                      )}

                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-400">
                          {msg.attachments.map((att) => (
                            <span key={att.id} className="font-mono">
                              Attached: {att.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-2 border-t border-slate-800/80 pt-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCitations((prev) => ({
                                ...prev,
                                [msg.id]: !citationsOpen,
                              }))
                            }
                            className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
                          >
                            {citationsOpen
                              ? `Hide ${msg.citations.length} Grounded Citation(s)`
                              : `Show ${msg.citations.length} Grounded Citation(s)`}
                          </button>
                          {citationsOpen && (
                            <div className="mt-2.5 space-y-2">
                              {msg.citations.map((c) => (
                                <div
                                  key={c.id}
                                  className="rounded-md border border-slate-800 bg-[#060913] p-2.5 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-medium text-slate-200">{c.title}</span>
                                    <span className="font-mono text-[11px] text-slate-400">
                                      {c.sourceType.replace('_', ' ')}
                                      {c.score !== undefined ? ` · ${c.score.toFixed(2)}` : ''}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-slate-400">{c.snippet}</p>
                                  {c.url && /^https?:\/\//i.test(c.url) && (
                                    <a
                                      href={c.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="mt-1 inline-block text-cyan-300 underline"
                                    >
                                      {c.url}
                                    </a>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}

                {isStreaming && (
                  <article className="flex flex-col gap-3 rounded-xl border border-cyan-500/30 bg-[#0b1120] p-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-cyan-300">
                        AETHER · {streamingStatus || 'Processing...'}
                      </span>
                      <button
                        type="button"
                        onClick={onAbortStream}
                        className="rounded px-2 py-0.5 text-xs text-amber-300 hover:bg-slate-800"
                      >
                        Stop
                      </button>
                    </div>
                    {streamingText ? (
                      <MarkdownView content={streamingText} />
                    ) : (
                      <p className="font-mono text-xs text-slate-400">
                        {streamingStatus || 'Awaiting model stream...'}
                      </p>
                    )}
                    {streamingCitations.length > 0 && (
                      <p className="text-xs text-slate-400">
                        Retrieved {streamingCitations.length} relevant memory source(s).
                      </p>
                    )}
                  </article>
                )}

                <div ref={scrollEndRef} />
              </div>
            </div>

            {/* Composer */}
            <div className="border-t border-slate-800/80 bg-[#0b1120] px-4 py-3 sm:px-8">
              <form
                onSubmit={handleSend}
                className="mx-auto flex max-w-3xl flex-col gap-2 rounded-lg border border-slate-700/80 bg-[#060913] p-3 focus-within:border-cyan-500/60"
              >
                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="inline-flex items-center gap-1.5 rounded bg-slate-800/70 px-2 py-1 font-mono text-xs text-slate-200"
                      >
                        <span>{att.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                          }
                          aria-label={`Remove ${att.name}`}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Write a message or speak in English / বাংলা..."
                  className="w-full resize-none bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.md,.json,.ts,.tsx,.js,.py,.csv"
                      multiple
                      onChange={handleAttachFiles}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0b1120] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap shrink-0"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>Attach</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUseWebSearch((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                        useWebSearch
                          ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                          : 'border-slate-800 bg-[#0b1120] text-slate-400 hover:text-white'
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>Web Grounding</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleVoiceInput}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                        orbState === 'listening'
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                          : 'border-slate-800 bg-[#0b1120] text-slate-300 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      {orbState === 'listening' ? (
                        <>
                          <MicOff className="h-3.5 w-3.5" />
                          <span>Listening</span>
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
                    disabled={!input.trim() || isStreaming}
                    className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <span>Send</span>
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <p className="text-sm text-slate-400">Create a conversation to start exploring with AETHER.</p>
            <button
              type="button"
              onClick={onCreateConversation}
              className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Start New Conversation
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
