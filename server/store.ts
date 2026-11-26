import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  Conversation,
  MemoryItem,
  PersonalityConfig,
  ProjectItem,
  RoutineTask,
  SystemMilestone,
  UserProfile,
  VoiceConfig,
} from '../src/types/aether.ts';
import { AETHER_VERSION } from './identity.ts';

export interface AetherStoreData {
  userProfile: UserProfile;
  personality: PersonalityConfig;
  voiceConfig: VoiceConfig;
  conversations: Conversation[];
  memories: MemoryItem[];
  projects: ProjectItem[];
  routines: RoutineTask[];
  systemHistory: SystemMilestone[];
}

const DATA_DIR = path.resolve(process.cwd(), '.aether-data');
const STORE_PATH = path.join(DATA_DIR, 'aether-store.json');

function createInitialStore(): AetherStoreData {
  const now = new Date().toISOString();
  const todayStr = now.slice(0, 10);

  return {
    userProfile: {
      name: 'Explorer',
      birthday: '',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      preferredLanguage: 'en',
      greetingEnabled: true,
      hasLaunchedBefore: false,
      lastSessionAt: null,
      lastGreetingHash: null,
      activeProjectId: 'proj-observatory-rag',
      familyMembers: [],
      dailySchedule: {
        morningStartHour: 6,
        focusPeakHour: 10,
        eveningStartHour: 17,
        nightStartHour: 21,
      },
    },
    personality: {
      warmth: 72,
      curiosity: 86,
      directness: 78,
      wit: 44,
      analyticalDepth: 84,
      explanationStyle: 'adaptive',
      challengeAssumptions: true,
      admitUncertainty: true,
      customDirectives: '',
    },
    voiceConfig: {
      provider: 'browser',
      browserVoiceURI: '',
      geminiVoiceName: 'Kore',
      language: 'en-US',
      speed: 1.0,
      pitch: 1.0,
      tone: 'calm-observatory',
      interruptionBehavior: 'stop_immediately',
      autoSpeakResponses: false,
    },
    conversations: [],
    memories: [
      {
        id: 'mem-lore-origin',
        title: 'AETHER Fictional Origin Summary',
        content:
          'Fictional Lore: AETHER was authored as an observatory experiment in linking fragmented research notes into a disciplined personal intelligence system.',
        provenance: 'fictional_lore',
        tags: ['origin', 'lore', 'observatory'],
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-proj-architecture',
        title: 'Provenance-Separated Memory Architecture',
        content:
          'AETHER separates explicit user-approved memories, conversation records, uploaded documents, project specs, generated summaries, and fictional lore so unverified summaries are never treated as user facts.',
        provenance: 'project_info',
        tags: ['rag', 'provenance', 'architecture'],
        projectId: 'proj-observatory-rag',
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    projects: [
      {
        id: 'proj-observatory-rag',
        title: 'Personal Knowledge & RAG Observatory',
        domain: 'Systems & Retrieval',
        description:
          'Organize personal notes, technical documents, and verified memories with vector embeddings and strict citation provenance.',
        status: 'active',
        workspaceType: 'hybrid',
        nextMilestone: 'Upload a reference document or save key preferences in Memory Universe',
        dueDate: todayStr,
        notes: 'Initial observatory workspace ready for document ingestion and semantic queries.',
        createdAt: now,
        updatedAt: now,
      },
    ],
    routines: [
      {
        id: 'routine-morning-focus',
        title: 'Morning Deep Exploration Block',
        description:
          'Tackle high-concentration reasoning, architecture design, or coding before reactive interruptions begin.',
        category: 'deep_work',
        timeWindow: 'morning',
        priority: 'high',
        projectId: 'proj-observatory-rag',
        completedDates: [],
        createdAt: now,
      },
      {
        id: 'routine-afternoon-research',
        title: 'Afternoon Investigation & Literature Review',
        description:
          'Use Research Lab to verify open technical questions and index key findings into Memory Universe.',
        category: 'research',
        timeWindow: 'afternoon',
        priority: 'medium',
        projectId: 'proj-observatory-rag',
        completedDates: [],
        createdAt: now,
      },
      {
        id: 'routine-evening-synthesis',
        title: 'Evening Progress Review & Next-Day Plan',
        description:
          'Capture what worked today, approve valuable memories, and queue tomorrow’s top milestone.',
        category: 'reflection',
        timeWindow: 'evening',
        priority: 'medium',
        completedDates: [],
        createdAt: now,
      },
      {
        id: 'routine-night-winddown',
        title: 'Night Rest & Screen Wind-Down',
        description:
          'Wrap up open thoughts briefly so tomorrow begins with clarity rather than late-night cognitive fatigue.',
        category: 'health',
        timeWindow: 'night',
        priority: 'high',
        completedDates: [],
        createdAt: now,
      },
    ],
    systemHistory: [
      {
        id: 'sys-init-1',
        timestamp: now,
        category: 'version',
        title: `AETHER ${AETHER_VERSION} Initialized`,
        detail:
          'Bootstrapped full-stack Node.js + React workspace with persistent store, provenance RAG engine, 3D Observatory Orb, and bilingual voice pipeline.',
        version: AETHER_VERSION,
      },
      {
        id: 'sys-init-2',
        timestamp: now,
        category: 'capability',
        title: 'Provenance-Tagged RAG & Embedding Index Ready',
        detail:
          'Configured gemini-embedding-2 vector indexing with strict separation across user-approved memories, documents, projects, summaries, and fictional lore.',
        version: AETHER_VERSION,
      },
      {
        id: 'sys-init-3',
        timestamp: now,
        category: 'capability',
        title: 'Daily Cadence, Birthday & Family Day Engine Active',
        detail:
          'Activated morning/afternoon/evening/night rhythm tracking, user & family birthday recognition, AETHER Family Days calendar, and proactive action recommendations.',
        version: AETHER_VERSION,
      },
    ],
  };
}

let cachedStore: AetherStoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureStoreLoaded(): AetherStoreData {
  if (cachedStore) return cachedStore;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AetherStoreData>;
      const defaults = createInitialStore();
      cachedStore = {
        userProfile: {
          ...defaults.userProfile,
          ...parsed.userProfile,
          dailySchedule: {
            ...defaults.userProfile.dailySchedule,
            ...(parsed.userProfile?.dailySchedule ?? {}),
          },
          familyMembers: parsed.userProfile?.familyMembers ?? defaults.userProfile.familyMembers,
        },
        personality: { ...defaults.personality, ...parsed.personality },
        voiceConfig: { ...defaults.voiceConfig, ...parsed.voiceConfig },
        conversations: parsed.conversations ?? defaults.conversations,
        memories: parsed.memories ?? defaults.memories,
        projects: parsed.projects ?? defaults.projects,
        routines: parsed.routines ?? defaults.routines,
        systemHistory: parsed.systemHistory ?? defaults.systemHistory,
      };
      return cachedStore;
    } catch {
      cachedStore = createInitialStore();
      persistStoreSync(cachedStore);
      return cachedStore;
    }
  }

  cachedStore = createInitialStore();
  persistStoreSync(cachedStore);
  return cachedStore;
}

function persistStoreSync(data: AetherStoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function getStore(): AetherStoreData {
  return ensureStoreLoaded();
}

export async function updateStore(
  mutator: (store: AetherStoreData) => void,
): Promise<AetherStoreData> {
  const store = ensureStoreLoaded();
  mutator(store);
  writeQueue = writeQueue.then(() => {
    persistStoreSync(store);
  });
  await writeQueue;
  return store;
}

export function appendSystemMilestone(
  store: AetherStoreData,
  category: SystemMilestone['category'],
  title: string,
  detail: string,
): void {
  store.systemHistory.unshift({
    id: `sys-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    category,
    title,
    detail,
    version: AETHER_VERSION,
  });
  if (store.systemHistory.length > 200) {
    store.systemHistory = store.systemHistory.slice(0, 200);
  }
}
