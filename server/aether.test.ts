import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_LAUNCH_GREETING,
  buildGreeting,
  buildRecommendations,
  detectSpecialOccasions,
  resolveTimeOfDay,
} from './greeting.ts';
import { buildAetherSystemInstruction } from './personality.ts';
import { chunkDocumentText, retrieveRelevantMemories } from './rag.ts';
import type { AetherStoreData } from './store.ts';

function makeMockStore(overrides: Partial<AetherStoreData> = {}): AetherStoreData {
  const now = '2026-11-26T08:00:00.000Z';
  return {
    userProfile: {
      name: 'Srijani',
      birthday: '1998-11-26',
      timezone: 'UTC',
      preferredLanguage: 'bilingual',
      greetingEnabled: true,
      hasLaunchedBefore: true,
      lastSessionAt: now,
      lastGreetingHash: null,
      activeProjectId: 'proj-1',
      familyMembers: [
        {
          id: 'fam-1',
          name: 'Aarav',
          relation: 'Brother',
          birthday: '1995-11-26',
        },
      ],
      dailySchedule: {
        morningStartHour: 6,
        focusPeakHour: 10,
        eveningStartHour: 17,
        nightStartHour: 21,
      },
    },
    personality: {
      warmth: 75,
      curiosity: 85,
      directness: 80,
      wit: 40,
      analyticalDepth: 90,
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
        id: 'mem-1',
        title: 'User Architecture Preference',
        content: 'Prefer modular TypeScript services with explicit provenance tracking.',
        provenance: 'user_approved',
        tags: ['typescript', 'architecture'],
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-2',
        title: 'Unverified Auto Summary',
        content: 'Unapproved summary claim about typescript.',
        provenance: 'system_summary',
        tags: ['typescript'],
        approved: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    projects: [
      {
        id: 'proj-1',
        title: 'AETHER Core',
        domain: 'Systems',
        description: 'Build reliable RAG.',
        status: 'active',
        workspaceType: 'code',
        nextMilestone: 'Verify vector embeddings',
        dueDate: '2026-12-01',
        notes: '',
        createdAt: now,
        updatedAt: now,
      },
    ],
    routines: [
      {
        id: 'rout-1',
        title: 'Morning Focus',
        description: 'Deep work block',
        category: 'deep_work',
        timeWindow: 'morning',
        priority: 'high',
        completedDates: [],
        createdAt: now,
      },
    ],
    systemHistory: [],
    ...overrides,
  };
}

test('First-launch greeting returns exact canonical AETHER introduction', () => {
  const store = makeMockStore();
  store.userProfile.hasLaunchedBefore = false;
  const greeting = buildGreeting(store, { now: new Date('2026-11-26T09:00:00') });
  assert.equal(greeting.isFirstLaunch, true);
  assert.equal(greeting.text, FIRST_LAUNCH_GREETING);
});

test('Morning, Night, Birthday, and AETHER Family Day detection work accurately', () => {
  const store = makeMockStore();
  const morningDate = new Date('2026-11-26T08:30:00');
  const nightDate = new Date('2026-11-26T22:30:00');

  assert.equal(resolveTimeOfDay(morningDate.getHours(), store.userProfile.dailySchedule), 'morning');
  assert.equal(resolveTimeOfDay(nightDate.getHours(), store.userProfile.dailySchedule), 'night');

  const occasions = detectSpecialOccasions(store, morningDate);
  assert.ok(occasions.some((o) => o.type === 'user_birthday'));
  assert.ok(occasions.some((o) => o.type === 'family_birthday'));
  assert.ok(occasions.some((o) => o.type === 'aether_family_day' && o.isFictional));

  const greeting = buildGreeting(store, { now: morningDate });
  assert.match(greeting.text, /Happy birthday/i);
  assert.match(greeting.text, /Synthesis & Kinship Day/i);

  const recs = buildRecommendations(store, morningDate);
  assert.ok(recs.length >= 2);
});

test('RAG retrieval respects provenance and excludes unapproved system summaries by default', async () => {
  const store = makeMockStore();
  const results = await retrieveRelevantMemories(store, {
    query: 'typescript architecture',
    topK: 5,
  });
  assert.ok(results.some((r) => r.id === 'mem-1'));
  assert.ok(!results.some((r) => r.id === 'mem-2'));
});

test('Document chunker splits long text cleanly and system prompt includes honesty constraints', () => {
  const longText = Array.from({ length: 12 }, (_, i) => `Paragraph ${i}: ` + 'x'.repeat(180)).join('\n\n');
  const chunks = chunkDocumentText(longText, 500);
  assert.ok(chunks.length >= 3);

  const store = makeMockStore();
  const prompt = buildAetherSystemInstruction({
    userProfile: store.userProfile,
    personality: store.personality,
    activeProject: store.projects[0],
    retrievedMemories: [],
    occasions: [],
    recommendations: [],
    recentConversations: [],
    language: 'bilingual',
    timeOfDay: 'morning',
    localIsoTime: 'Thu, Nov 26, 8:30 AM',
    isFirstUserTurnInConversation: true,
  });
  assert.match(prompt, /NEVER claim to be human/i);
  assert.match(prompt, /Bengali/i);
});
