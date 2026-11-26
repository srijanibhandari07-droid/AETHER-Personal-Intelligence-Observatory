export type OrbState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'retrieving'
  | 'speaking'
  | 'offline'
  | 'error';

export type NavSection =
  | 'home'
  | 'conversations'
  | 'memory'
  | 'research'
  | 'codelab'
  | 'observatory'
  | 'projects'
  | 'history'
  | 'settings';

export type MemoryProvenance =
  | 'user_approved'
  | 'conversation_history'
  | 'uploaded_document'
  | 'project_info'
  | 'system_summary'
  | 'fictional_lore';

export type TimeWindow = 'morning' | 'afternoon' | 'evening' | 'night' | 'anytime';

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  birthday: string; // YYYY-MM-DD or MM-DD
  notes?: string;
}

export interface DailyScheduleConfig {
  morningStartHour: number; // e.g. 6
  focusPeakHour: number; // e.g. 10
  eveningStartHour: number; // e.g. 17
  nightStartHour: number; // e.g. 21
}

export interface UserProfile {
  name: string;
  birthday: string; // YYYY-MM-DD or MM-DD or ''
  timezone: string;
  preferredLanguage: 'en' | 'bn' | 'bilingual';
  greetingEnabled: boolean;
  hasLaunchedBefore: boolean;
  lastSessionAt: string | null;
  lastGreetingHash: string | null;
  activeProjectId: string | null;
  familyMembers: FamilyMember[];
  dailySchedule: DailyScheduleConfig;
}

export interface PersonalityConfig {
  warmth: number; // 0 - 100
  curiosity: number; // 0 - 100
  directness: number; // 0 - 100
  wit: number; // 0 - 100
  analyticalDepth: number; // 0 - 100
  explanationStyle: 'adaptive' | 'concise' | 'thorough' | 'socratic';
  challengeAssumptions: boolean;
  admitUncertainty: boolean;
  customDirectives: string;
}

export interface VoiceConfig {
  provider: 'browser' | 'gemini-tts';
  browserVoiceURI: string;
  geminiVoiceName: 'Kore' | 'Charon' | 'Puck' | 'Fenrir' | 'Zephyr';
  language: 'en-US' | 'bn-BD' | 'bn-IN';
  speed: number; // 0.6 - 1.5
  pitch: number; // 0.7 - 1.3
  tone: 'calm-observatory' | 'warm-mentor' | 'crisp-analytical';
  interruptionBehavior: 'stop_immediately' | 'pause_and_listen' | 'ignore';
  autoSpeakResponses: boolean;
}

export interface Citation {
  id: string;
  title: string;
  sourceType: MemoryProvenance | 'web';
  snippet: string;
  score?: number;
  url?: string;
  createdAt?: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  content: string;
  size: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  citations?: Citation[];
  attachments?: ChatAttachment[];
  createdAt: string;
  editedAt?: string;
  language?: string;
}

export interface Conversation {
  id: string;
  title: string;
  projectId: string | null;
  language: 'en' | 'bn' | 'bilingual';
  model: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  title: string;
  content: string;
  provenance: MemoryProvenance;
  tags: string[];
  projectId?: string | null;
  sourceRef?: string;
  approved: boolean;
  embedding?: number[];
  embeddingModel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  domain: string;
  description: string;
  status: 'active' | 'paused' | 'completed';
  workspaceType: 'research' | 'code' | 'hybrid';
  nextMilestone: string;
  dueDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoutineTask {
  id: string;
  title: string;
  description: string;
  category: 'deep_work' | 'research' | 'health' | 'reflection' | 'personal' | 'family';
  timeWindow: TimeWindow;
  priority: 'high' | 'medium' | 'low';
  dueDate?: string;
  projectId?: string | null;
  completedDates: string[]; // YYYY-MM-DD
  createdAt: string;
}

export interface SystemMilestone {
  id: string;
  timestamp: string;
  category: 'milestone' | 'capability' | 'configuration' | 'task' | 'version';
  title: string;
  detail: string;
  version: string;
}

export interface FictionalOriginStage {
  id: string;
  era: string;
  phase: string;
  title: string;
  narrative: string;
  emergentCapability: string;
}

export interface AetherFamilyDay {
  id: string;
  monthDay: string; // MM-DD
  title: string;
  lineageRole: string;
  description: string;
  greetingNote: string;
  isFictional: true;
}

export interface CapabilityEntry {
  id: string;
  name: string;
  category: string;
  status: 'operational' | 'degraded' | 'unavailable';
  description: string;
  detail: string;
}

export interface ModelOption {
  id: string;
  label: string;
  tier: 'standard' | 'reasoning';
  description: string;
  requiresPaidTier?: boolean;
}

export interface AetherIdentity {
  name: string;
  acronymExpansion: string;
  tagline: string;
  version: string;
  avatarUrl: string;
  observatoryImageUrl: string;
  summary: string;
  corePrinciples: string[];
  conversationRules: string[];
  capabilities: CapabilityEntry[];
  models: ModelOption[];
}

export interface ActionRecommendation {
  id: string;
  title: string;
  reason: string;
  timeWindow: TimeWindow;
  urgency: 'now' | 'upcoming' | 'gentle';
  sourceType: 'routine' | 'project' | 'birthday' | 'family_day' | 'conversation';
  targetSection: NavSection;
  taskId?: string;
  projectId?: string;
  conversationId?: string;
}

export interface SpecialOccasion {
  type: 'user_birthday' | 'family_birthday' | 'aether_family_day';
  title: string;
  detail: string;
  isFictional: boolean;
}

export interface GreetingPayload {
  text: string;
  isFirstLaunch: boolean;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night';
  localTimeLabel: string;
  occasions: SpecialOccasion[];
  enabled: boolean;
}

export interface HealthStatus {
  ok: boolean;
  uptimeSeconds: number;
  geminiConfigured: boolean;
  storageReady: boolean;
  vectorIndexedCount: number;
  totalMemories: number;
  totalConversations: number;
  activeModelDefault: string;
  timestamp: string;
}

export interface BootstrapPayload {
  identity: AetherIdentity;
  fictionalOrigin: FictionalOriginStage[];
  aetherFamilyDays: AetherFamilyDay[];
  systemHistory: SystemMilestone[];
  userProfile: UserProfile;
  personality: PersonalityConfig;
  voiceConfig: VoiceConfig;
  greeting: GreetingPayload;
  recommendations: ActionRecommendation[];
  conversations: Conversation[];
  projects: ProjectItem[];
  memories: MemoryItem[];
  routines: RoutineTask[];
  health: HealthStatus;
}
