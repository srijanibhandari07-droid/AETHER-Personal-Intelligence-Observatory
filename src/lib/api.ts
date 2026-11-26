import type {
  ActionRecommendation,
  BootstrapPayload,
  ChatAttachment,
  ChatMessage,
  Citation,
  Conversation,
  GreetingPayload,
  HealthStatus,
  MemoryItem,
  MemoryProvenance,
  PersonalityConfig,
  ProjectItem,
  RoutineTask,
  SpecialOccasion,
  SystemMilestone,
  UserProfile,
  VoiceConfig,
} from '../types/aether';

function baseHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-client-iso': new Date().toISOString(),
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...baseHeaders(),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const aetherApi = {
  bootstrap: (): Promise<BootstrapPayload> => requestJson('/api/bootstrap'),
  health: (): Promise<HealthStatus> => requestJson('/api/health'),
  refreshGreeting: (): Promise<{
    greeting: GreetingPayload;
    recommendations: ActionRecommendation[];
  }> => requestJson('/api/greeting/refresh', { method: 'POST', body: '{}' }),

  updateProfile: (
    patch: Partial<UserProfile>,
  ): Promise<{
    userProfile: UserProfile;
    greeting: GreetingPayload;
    recommendations: ActionRecommendation[];
    systemHistory: SystemMilestone[];
  }> => requestJson('/api/profile', { method: 'PUT', body: JSON.stringify(patch) }),

  updatePersonality: (
    patch: Partial<PersonalityConfig>,
  ): Promise<{ personality: PersonalityConfig; systemHistory: SystemMilestone[] }> =>
    requestJson('/api/personality', { method: 'PUT', body: JSON.stringify(patch) }),

  updateVoice: (
    patch: Partial<VoiceConfig>,
  ): Promise<{ voiceConfig: VoiceConfig; systemHistory: SystemMilestone[] }> =>
    requestJson('/api/voice', { method: 'PUT', body: JSON.stringify(patch) }),

  createConversation: (payload: {
    title?: string;
    projectId?: string | null;
    language?: 'en' | 'bn' | 'bilingual';
    model?: string;
  }): Promise<{ conversation: Conversation }> =>
    requestJson('/api/conversations', { method: 'POST', body: JSON.stringify(payload) }),

  updateConversation: (
    id: string,
    patch: Partial<Pick<Conversation, 'title' | 'projectId' | 'language' | 'model'>>,
  ): Promise<{ conversation: Conversation }> =>
    requestJson(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteConversation: (id: string): Promise<{ ok: boolean }> =>
    requestJson(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  searchConversations: (q: string): Promise<{ results: Conversation[] }> =>
    requestJson(`/api/conversations/search?q=${encodeURIComponent(q)}`),

  queryMemories: (payload: {
    query: string;
    includeUnapprovedSummaries?: boolean;
    includeFictionalLore?: boolean;
  }): Promise<{ citations: Citation[] }> =>
    requestJson('/api/memories/query', { method: 'POST', body: JSON.stringify(payload) }),

  createMemory: (payload: {
    title: string;
    content: string;
    provenance: MemoryProvenance;
    tags: string[];
    projectId?: string | null;
  }): Promise<{ memory: MemoryItem; systemHistory: SystemMilestone[] }> =>
    requestJson('/api/memories', { method: 'POST', body: JSON.stringify(payload) }),

  updateMemory: (
    id: string,
    patch: Partial<Pick<MemoryItem, 'title' | 'content' | 'approved' | 'tags'>>,
  ): Promise<{ memory: MemoryItem }> =>
    requestJson(`/api/memories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  deleteMemory: (id: string): Promise<{ ok: boolean }> =>
    requestJson(`/api/memories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  uploadDocument: (payload: {
    filename: string;
    content: string;
    projectId?: string | null;
    tags?: string[];
  }): Promise<{
    createdCount: number;
    memories: MemoryItem[];
    systemHistory: SystemMilestone[];
  }> => requestJson('/api/documents/upload', { method: 'POST', body: JSON.stringify(payload) }),

  createProject: (
    payload: Partial<ProjectItem> & { title: string },
  ): Promise<{ project: ProjectItem; systemHistory: SystemMilestone[] }> =>
    requestJson('/api/projects', { method: 'POST', body: JSON.stringify(payload) }),

  updateProject: (id: string, patch: Partial<ProjectItem>): Promise<{ project: ProjectItem }> =>
    requestJson(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  deleteProject: (id: string): Promise<{ ok: boolean }> =>
    requestJson(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getRecommendations: (): Promise<{
    recommendations: ActionRecommendation[];
    occasions: SpecialOccasion[];
    timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night';
  }> => requestJson('/api/recommendations'),

  createRoutine: (
    payload: Partial<RoutineTask> & { title: string },
  ): Promise<{ routine: RoutineTask; recommendations: ActionRecommendation[] }> =>
    requestJson('/api/routines', { method: 'POST', body: JSON.stringify(payload) }),

  updateRoutine: (
    id: string,
    patch: Partial<RoutineTask> & { toggleCompleteToday?: boolean },
  ): Promise<{
    routine: RoutineTask;
    recommendations: ActionRecommendation[];
    systemHistory: SystemMilestone[];
  }> =>
    requestJson(`/api/routines/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  deleteRoutine: (id: string): Promise<{ ok: boolean; recommendations: ActionRecommendation[] }> =>
    requestJson(`/api/routines/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  runResearch: (payload: {
    query: string;
    model?: string;
    useWebSearch?: boolean;
  }): Promise<{ report: string; citations: Citation[]; systemHistory: SystemMilestone[] }> =>
    requestJson('/api/research/run', { method: 'POST', body: JSON.stringify(payload) }),

  analyzeCode: (payload: {
    code: string;
    objective: string;
    language: string;
    mode: string;
    model?: string;
  }): Promise<{ analysis: string; citations: Citation[]; systemHistory: SystemMilestone[] }> =>
    requestJson('/api/codelab/analyze', { method: 'POST', body: JSON.stringify(payload) }),

  synthesizeSpeech: (payload: {
    text: string;
    voiceName?: string;
    tone?: string;
  }): Promise<{ audioBase64: string; mimeType: string }> =>
    requestJson('/api/voice/tts', { method: 'POST', body: JSON.stringify(payload) }),

  streamChat: async (
    payload: {
      conversationId: string;
      message: string;
      model: string;
      language: 'en' | 'bn' | 'bilingual';
      projectId?: string | null;
      useWebSearch?: boolean;
      attachments?: ChatAttachment[];
      editMessageId?: string;
      regenerateFromMessageId?: string;
    },
    handlers: {
      onStatus?: (state: 'retrieving' | 'thinking', detail: string) => void;
      onCitations?: (citations: Citation[]) => void;
      onChunk?: (text: string) => void;
      onDone?: (data: { conversation: Conversation; assistantMessage: ChatMessage }) => void;
      onError?: (message: string) => void;
    },
    signal?: AbortSignal,
  ): Promise<void> => {
    const res = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: baseHeaders(),
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok || !res.body) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Stream connection failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        if (!block.trim()) continue;
        let eventName = 'message';
        let dataLine = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLine += line.slice(5).trim();
          }
        }
        if (!dataLine) continue;
        const parsed = JSON.parse(dataLine);
        if (eventName === 'status') {
          handlers.onStatus?.(parsed.state, parsed.detail);
        } else if (eventName === 'citations') {
          handlers.onCitations?.(parsed.citations ?? []);
        } else if (eventName === 'chunk') {
          handlers.onChunk?.(parsed.text ?? '');
        } else if (eventName === 'done') {
          handlers.onDone?.(parsed);
        } else if (eventName === 'error') {
          handlers.onError?.(parsed.message || 'Streaming error');
        }
      }
    }
  },
};
