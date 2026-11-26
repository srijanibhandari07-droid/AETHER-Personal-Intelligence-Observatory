import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import type {
  BootstrapPayload,
  ChatAttachment,
  ChatMessage,
  Citation,
  Conversation,
  HealthStatus,
  MemoryItem,
  MemoryProvenance,
  ProjectItem,
  RoutineTask,
} from '../src/types/aether.ts';
import {
  AVAILABLE_MODELS,
  DEFAULT_MODEL_ID,
  TTS_MODEL_ID,
  formatGeminiError,
  getGeminiClient,
  isGeminiConfigured,
} from './gemini.ts';
import {
  AETHER_FAMILY_DAYS,
  FICTIONAL_ORIGIN_TIMELINE,
  getAetherIdentity,
} from './identity.ts';
import {
  appendSystemMilestone,
  getStore,
  updateStore,
} from './store.ts';
import {
  chunkDocumentText,
  ensureMemoryEmbedding,
  retrieveRelevantMemories,
} from './rag.ts';
import { buildAetherSystemInstruction } from './personality.ts';
import {
  buildGreeting,
  buildRecommendations,
  detectSpecialOccasions,
  resolveTimeOfDay,
} from './greeting.ts';

const START_TIME = Date.now();

function parseClientDate(req: Request): Date {
  const raw =
    (typeof req.query.clientIso === 'string' && req.query.clientIso) ||
    (typeof req.body?.clientIso === 'string' && req.body.clientIso) ||
    req.header('x-client-iso');
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function buildHealthStatus(): HealthStatus {
  const store = getStore();
  const vectorIndexedCount = store.memories.filter(
    (m) => Array.isArray(m.embedding) && m.embedding.length > 0,
  ).length;
  return {
    ok: true,
    uptimeSeconds: Math.floor((Date.now() - START_TIME) / 1000),
    geminiConfigured: isGeminiConfigured(),
    storageReady: true,
    vectorIndexedCount,
    totalMemories: store.memories.length,
    totalConversations: store.conversations.length,
    activeModelDefault: DEFAULT_MODEL_ID,
    timestamp: new Date().toISOString(),
  };
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json(buildHealthStatus());
  });

  router.get('/bootstrap', async (req: Request, res: Response) => {
    const now = parseClientDate(req);
    const store = getStore();

    // Index un-embedded memories in background if Gemini is configured
    if (isGeminiConfigured()) {
      const needsEmbedding = store.memories.filter(
        (m) => !m.embedding || m.embedding.length === 0,
      );
      if (needsEmbedding.length > 0) {
        await updateStore(async (s) => {
          for (const item of s.memories) {
            if (!item.embedding || item.embedding.length === 0) {
              await ensureMemoryEmbedding(item);
            }
          }
        }).catch(() => undefined);
      }
    }

    const currentStore = getStore();
    const greeting = buildGreeting(currentStore, { now });
    const recommendations = buildRecommendations(currentStore, now);

    // Record greeting hash and mark first launch acknowledged after delivering initial greeting
    if (currentStore.userProfile.hasLaunchedBefore && greeting.text) {
      await updateStore((s) => {
        s.userProfile.lastSessionAt = now.toISOString();
        s.userProfile.lastGreetingHash = greeting.text.split('.')[0];
      });
    } else if (!currentStore.userProfile.hasLaunchedBefore) {
      await updateStore((s) => {
        s.userProfile.hasLaunchedBefore = true;
        s.userProfile.lastSessionAt = now.toISOString();
        appendSystemMilestone(
          s,
          'milestone',
          'First Workspace Launch Completed',
          'Delivered initial AETHER greeting and initialized persistent collaboration state.',
        );
      });
    }

    const payload: BootstrapPayload = {
      identity: getAetherIdentity(),
      fictionalOrigin: FICTIONAL_ORIGIN_TIMELINE,
      aetherFamilyDays: AETHER_FAMILY_DAYS,
      systemHistory: currentStore.systemHistory,
      userProfile: currentStore.userProfile,
      personality: currentStore.personality,
      voiceConfig: currentStore.voiceConfig,
      greeting,
      recommendations,
      conversations: currentStore.conversations,
      projects: currentStore.projects,
      memories: currentStore.memories.map(({ embedding: _e, ...rest }) => rest),
      routines: currentStore.routines,
      health: buildHealthStatus(),
    };

    res.json(payload);
  });

  router.post('/greeting/refresh', async (req: Request, res: Response) => {
    const now = parseClientDate(req);
    const store = getStore();
    const greeting = buildGreeting(store, { now, forceRefresh: true });
    await updateStore((s) => {
      s.userProfile.hasLaunchedBefore = true;
      s.userProfile.lastSessionAt = now.toISOString();
      if (greeting.text) {
        s.userProfile.lastGreetingHash = greeting.text.split('.')[0];
      }
    });
    res.json({ greeting, recommendations: buildRecommendations(getStore(), now) });
  });

  router.put('/profile', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const now = parseClientDate(req);

    const updated = await updateStore((s) => {
      if (typeof body.name === 'string') {
        s.userProfile.name = body.name.trim().slice(0, 80) || 'Explorer';
      }
      if (typeof body.birthday === 'string') {
        s.userProfile.birthday = body.birthday.trim().slice(0, 20);
      }
      if (typeof body.timezone === 'string') {
        s.userProfile.timezone = body.timezone.trim().slice(0, 80);
      }
      if (
        body.preferredLanguage === 'en' ||
        body.preferredLanguage === 'bn' ||
        body.preferredLanguage === 'bilingual'
      ) {
        s.userProfile.preferredLanguage = body.preferredLanguage;
      }
      if (typeof body.greetingEnabled === 'boolean') {
        s.userProfile.greetingEnabled = body.greetingEnabled;
      }
      if (body.activeProjectId === null || typeof body.activeProjectId === 'string') {
        s.userProfile.activeProjectId = body.activeProjectId;
      }
      if (Array.isArray(body.familyMembers)) {
        const rawMembers = body.familyMembers as Array<{
          id?: string;
          name?: string;
          relation?: string;
          birthday?: string;
          notes?: string;
        }>;
        s.userProfile.familyMembers = rawMembers
          .filter((m) => Boolean(m && typeof m === 'object' && m.name && m.birthday))
          .map((m) => ({
            id: typeof m.id === 'string' && m.id ? m.id : `fam-${crypto.randomUUID()}`,
            name: String(m.name).trim().slice(0, 80),
            relation: String(m.relation || 'Family').trim().slice(0, 60),
            birthday: String(m.birthday).trim().slice(0, 20),
            notes: typeof m.notes === 'string' ? m.notes.trim().slice(0, 240) : undefined,
          }));
      }
      if (body.dailySchedule && typeof body.dailySchedule === 'object') {
        const ds = body.dailySchedule;
        const clampHour = (val: unknown, fallback: number) => {
          const n = Number(val);
          return Number.isFinite(n) && n >= 0 && n <= 23 ? Math.round(n) : fallback;
        };
        s.userProfile.dailySchedule = {
          morningStartHour: clampHour(ds.morningStartHour, s.userProfile.dailySchedule.morningStartHour),
          focusPeakHour: clampHour(ds.focusPeakHour, s.userProfile.dailySchedule.focusPeakHour),
          eveningStartHour: clampHour(ds.eveningStartHour, s.userProfile.dailySchedule.eveningStartHour),
          nightStartHour: clampHour(ds.nightStartHour, s.userProfile.dailySchedule.nightStartHour),
        };
      }
      appendSystemMilestone(
        s,
        'configuration',
        'User Profile & Temporal Preferences Updated',
        `Updated profile settings for ${s.userProfile.name} (birthdays, daily cadence, or language preference).`,
      );
    });

    res.json({
      userProfile: updated.userProfile,
      greeting: buildGreeting(updated, { now }),
      recommendations: buildRecommendations(updated, now),
      systemHistory: updated.systemHistory,
    });
  });

  router.put('/personality', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const clampTrait = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
    };

    const updated = await updateStore((s) => {
      s.personality = {
        warmth: clampTrait(body.warmth, s.personality.warmth),
        curiosity: clampTrait(body.curiosity, s.personality.curiosity),
        directness: clampTrait(body.directness, s.personality.directness),
        wit: clampTrait(body.wit, s.personality.wit),
        analyticalDepth: clampTrait(body.analyticalDepth, s.personality.analyticalDepth),
        explanationStyle:
          body.explanationStyle === 'adaptive' ||
          body.explanationStyle === 'concise' ||
          body.explanationStyle === 'thorough' ||
          body.explanationStyle === 'socratic'
            ? body.explanationStyle
            : s.personality.explanationStyle,
        challengeAssumptions:
          typeof body.challengeAssumptions === 'boolean'
            ? body.challengeAssumptions
            : s.personality.challengeAssumptions,
        admitUncertainty:
          typeof body.admitUncertainty === 'boolean'
            ? body.admitUncertainty
            : s.personality.admitUncertainty,
        customDirectives:
          typeof body.customDirectives === 'string'
            ? body.customDirectives.trim().slice(0, 600)
            : s.personality.customDirectives,
      };
      appendSystemMilestone(
        s,
        'configuration',
        'Personality Engine Recalibrated',
        `Style set to ${s.personality.explanationStyle} (Warmth ${s.personality.warmth}, Analytical Depth ${s.personality.analyticalDepth}).`,
      );
    });

    res.json({ personality: updated.personality, systemHistory: updated.systemHistory });
  });

  router.put('/voice', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const updated = await updateStore((s) => {
      s.voiceConfig = {
        provider:
          body.provider === 'gemini-tts' || body.provider === 'browser'
            ? body.provider
            : s.voiceConfig.provider,
        browserVoiceURI:
          typeof body.browserVoiceURI === 'string'
            ? body.browserVoiceURI
            : s.voiceConfig.browserVoiceURI,
        geminiVoiceName:
          body.geminiVoiceName === 'Kore' ||
          body.geminiVoiceName === 'Charon' ||
          body.geminiVoiceName === 'Puck' ||
          body.geminiVoiceName === 'Fenrir' ||
          body.geminiVoiceName === 'Zephyr'
            ? body.geminiVoiceName
            : s.voiceConfig.geminiVoiceName,
        language:
          body.language === 'en-US' ||
          body.language === 'bn-BD' ||
          body.language === 'bn-IN'
            ? body.language
            : s.voiceConfig.language,
        speed:
          Number.isFinite(Number(body.speed))
            ? Math.max(0.6, Math.min(1.5, Number(body.speed)))
            : s.voiceConfig.speed,
        pitch:
          Number.isFinite(Number(body.pitch))
            ? Math.max(0.7, Math.min(1.3, Number(body.pitch)))
            : s.voiceConfig.pitch,
        tone:
          body.tone === 'calm-observatory' ||
          body.tone === 'warm-mentor' ||
          body.tone === 'crisp-analytical'
            ? body.tone
            : s.voiceConfig.tone,
        interruptionBehavior:
          body.interruptionBehavior === 'stop_immediately' ||
          body.interruptionBehavior === 'pause_and_listen' ||
          body.interruptionBehavior === 'ignore'
            ? body.interruptionBehavior
            : s.voiceConfig.interruptionBehavior,
        autoSpeakResponses:
          typeof body.autoSpeakResponses === 'boolean'
            ? body.autoSpeakResponses
            : s.voiceConfig.autoSpeakResponses,
      };
      appendSystemMilestone(
        s,
        'configuration',
        'Voice Identity Updated',
        `Voice set to ${s.voiceConfig.provider} (${s.voiceConfig.language}, ${s.voiceConfig.tone}).`,
      );
    });

    res.json({ voiceConfig: updated.voiceConfig, systemHistory: updated.systemHistory });
  });

  // Conversations CRUD + Search
  router.get('/conversations', (_req: Request, res: Response) => {
    res.json({ conversations: getStore().conversations });
  });

  router.get('/conversations/search', (req: Request, res: Response) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const store = getStore();
    if (!q) {
      return res.json({ results: store.conversations });
    }
    const results = store.conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
    res.json({ results });
  });

  router.post('/conversations', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: `conv-${crypto.randomUUID()}`,
      title:
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 120)
          : 'New Inquiry',
      projectId: typeof body.projectId === 'string' ? body.projectId : null,
      language:
        body.language === 'en' || body.language === 'bn' || body.language === 'bilingual'
          ? body.language
          : getStore().userProfile.preferredLanguage,
      model:
        typeof body.model === 'string' && AVAILABLE_MODELS.some((m) => m.id === body.model)
          ? body.model
          : DEFAULT_MODEL_ID,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };

    await updateStore((s) => {
      s.conversations.unshift(conv);
    });
    res.status(201).json({ conversation: conv });
  });

  router.patch('/conversations/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body ?? {};
    let found: Conversation | null = null;

    await updateStore((s) => {
      const target = s.conversations.find((c) => c.id === id);
      if (!target) return;
      if (typeof body.title === 'string' && body.title.trim()) {
        target.title = body.title.trim().slice(0, 120);
      }
      if (body.projectId === null || typeof body.projectId === 'string') {
        target.projectId = body.projectId;
      }
      if (body.language === 'en' || body.language === 'bn' || body.language === 'bilingual') {
        target.language = body.language;
      }
      if (typeof body.model === 'string' && AVAILABLE_MODELS.some((m) => m.id === body.model)) {
        target.model = body.model;
      }
      target.updatedAt = new Date().toISOString();
      found = target;
    });

    if (!found) return res.status(404).json({ error: 'Conversation not found' });
    res.json({ conversation: found });
  });

  router.delete('/conversations/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    let deleted = false;
    await updateStore((s) => {
      const before = s.conversations.length;
      s.conversations = s.conversations.filter((c) => c.id !== id);
      deleted = s.conversations.length < before;
    });
    if (!deleted) return res.status(404).json({ error: 'Conversation not found' });
    res.json({ ok: true });
  });

  // Streaming Chat Endpoint (SSE)
  router.post('/chat/stream', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const now = parseClientDate(req);
    const store = getStore();

    const conversationId = typeof body.conversationId === 'string' ? body.conversationId : '';
    const messageText = typeof body.message === 'string' ? body.message.trim() : '';
    const editMessageId = typeof body.editMessageId === 'string' ? body.editMessageId : null;
    const regenerateFromMessageId =
      typeof body.regenerateFromMessageId === 'string' ? body.regenerateFromMessageId : null;
    const requestedModel =
      typeof body.model === 'string' && AVAILABLE_MODELS.some((m) => m.id === body.model)
        ? body.model
        : DEFAULT_MODEL_ID;
    const language: 'en' | 'bn' | 'bilingual' =
      body.language === 'en' || body.language === 'bn' || body.language === 'bilingual'
        ? body.language
        : store.userProfile.preferredLanguage;
    const useWebSearch = Boolean(body.useWebSearch);
    const attachments: ChatAttachment[] = Array.isArray(body.attachments)
      ? body.attachments
          .filter(
            (a: unknown): a is ChatAttachment =>
              Boolean(a && typeof a === 'object' && 'name' in a && 'content' in a),
          )
          .slice(0, 4)
      : [];

    if (!messageText && !regenerateFromMessageId) {
      return res.status(400).json({ error: 'Message content is required.' });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in the server environment.',
      });
    }

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      // Ensure conversation exists
      let conv = store.conversations.find((c) => c.id === conversationId);
      if (!conv) {
        const createdAt = new Date().toISOString();
        conv = {
          id: conversationId || `conv-${crypto.randomUUID()}`,
          title: messageText.slice(0, 56) || 'New Conversation',
          projectId:
            typeof body.projectId === 'string'
              ? body.projectId
              : store.userProfile.activeProjectId,
          language,
          model: requestedModel,
          messages: [],
          createdAt,
          updatedAt: createdAt,
        };
        await updateStore((s) => {
          s.conversations.unshift(conv!);
        });
      }

      // Handle edit or regeneration cleanly
      let effectivePrompt = messageText;
      await updateStore((s) => {
        const target = s.conversations.find((c) => c.id === conv!.id);
        if (!target) return;

        if (editMessageId) {
          const idx = target.messages.findIndex((m) => m.id === editMessageId);
          if (idx !== -1) {
            target.messages[idx].content = messageText;
            target.messages[idx].editedAt = new Date().toISOString();
            target.messages = target.messages.slice(0, idx + 1);
          }
        } else if (regenerateFromMessageId) {
          const idx = target.messages.findIndex((m) => m.id === regenerateFromMessageId);
          if (idx !== -1) {
            // Find the preceding user message
            const prevUser = [...target.messages.slice(0, idx)]
              .reverse()
              .find((m) => m.role === 'user');
            if (prevUser) {
              effectivePrompt = prevUser.content;
            }
            target.messages = target.messages.slice(0, idx);
          }
        } else {
          const userMsg: ChatMessage = {
            id: `msg-${crypto.randomUUID()}`,
            role: 'user',
            content: messageText,
            attachments: attachments.length > 0 ? attachments : undefined,
            createdAt: new Date().toISOString(),
            language,
          };
          target.messages.push(userMsg);
          if (target.messages.length === 1 && target.title === 'New Inquiry') {
            target.title = messageText.slice(0, 56);
          }
        }
        target.model = requestedModel;
        target.language = language;
        target.updatedAt = new Date().toISOString();
        conv = target;
      });

      const activeConv = conv!;

      // Phase 1: Retrieve relevant memories via RAG
      sendEvent('status', { state: 'retrieving', detail: 'Querying provenance-verified memory...' });
      const activeProject =
        store.projects.find((p) => p.id === (activeConv.projectId ?? store.userProfile.activeProjectId)) ??
        null;

      const ragCitations = await retrieveRelevantMemories(getStore(), {
        query: effectivePrompt,
        topK: 5,
        projectId: activeProject?.id ?? null,
      });

      sendEvent('citations', { citations: ragCitations });

      // Phase 2: Build personality + context instruction
      sendEvent('status', { state: 'thinking', detail: `Reasoning via ${requestedModel}...` });

      const occasions = detectSpecialOccasions(getStore(), now);
      const recommendations = buildRecommendations(getStore(), now);
      const timeOfDay = resolveTimeOfDay(now.getHours(), getStore().userProfile.dailySchedule);

      const systemInstruction = buildAetherSystemInstruction({
        userProfile: getStore().userProfile,
        personality: getStore().personality,
        activeProject,
        retrievedMemories: ragCitations,
        occasions,
        recommendations,
        recentConversations: getStore().conversations.filter((c) => c.id !== conv!.id),
        language,
        timeOfDay,
        localIsoTime: now.toLocaleString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        }),
        isFirstUserTurnInConversation: conv.messages.length <= 1,
      });

      // Build contents from conversation history
      const contents = conv.messages.map((m, idx) => {
        const isLastUser = idx === conv!.messages.length - 1 && m.role === 'user';
        let text = m.content;
        if (isLastUser && m.attachments && m.attachments.length > 0) {
          const attachmentContext = m.attachments
            .map((a) => `\n\n[Attached File: ${a.name} (${a.mimeType})]\n${a.content.slice(0, 12000)}`)
            .join('');
          text += attachmentContext;
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text }],
        };
      });

      const ai = getGeminiClient();
      const responseStream = await ai.models.generateContentStream({
        model: requestedModel,
        contents,
        config: {
          systemInstruction,
          ...(useWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      let fullText = '';
      const webCitations: Citation[] = [];
      let startedSpeaking = false;

      for await (const chunk of responseStream) {
        if (!startedSpeaking) {
          startedSpeaking = true;
          sendEvent('status', { state: 'thinking', detail: 'Streaming response...' });
        }
        const delta = chunk.text ?? '';
        if (delta) {
          fullText += delta;
          sendEvent('chunk', { text: delta });
        }

        const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const gc of groundingChunks) {
            if (gc.web?.uri && !webCitations.some((w) => w.url === gc.web?.uri)) {
              webCitations.push({
                id: `web-${crypto.randomUUID()}`,
                title: gc.web.title || gc.web.uri,
                sourceType: 'web',
                snippet: 'Retrieved via live Google Search grounding.',
                url: gc.web.uri,
              });
            }
          }
        }
      }

      const combinedCitations = [...ragCitations, ...webCitations];
      const assistantMessage: ChatMessage = {
        id: `msg-${crypto.randomUUID()}`,
        role: 'assistant',
        content: fullText.trim() || 'No textual response was returned by the model.',
        model: requestedModel,
        citations: combinedCitations.length > 0 ? combinedCitations : undefined,
        createdAt: new Date().toISOString(),
        language,
      };

      const savedConv = await updateStore((s) => {
        const target = s.conversations.find((c) => c.id === conv!.id);
        if (!target) return;
        target.messages.push(assistantMessage);
        target.updatedAt = new Date().toISOString();
      });

      sendEvent('done', {
        conversation: savedConv.conversations.find((c) => c.id === conv!.id),
        assistantMessage,
      });
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendEvent('error', { status: formatted.status, message: formatted.message });
      res.end();
    }
  });

  // Neural TTS synthesis using gemini-3.8-flash-lite-tts
  router.post('/voice/tts', async (req: Request, res: Response) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const voiceName =
      req.body?.voiceName === 'Kore' ||
      req.body?.voiceName === 'Charon' ||
      req.body?.voiceName === 'Puck' ||
      req.body?.voiceName === 'Fenrir' ||
      req.body?.voiceName === 'Zephyr'
        ? req.body.voiceName
        : getStore().voiceConfig.geminiVoiceName;
    const tone = typeof req.body?.tone === 'string' ? req.body.tone : 'calm-observatory';

    if (!text) return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

    const styleMap: Record<string, string> = {
      'calm-observatory': 'Calm, articulate, measured, warm scientific intelligence',
      'warm-mentor': 'Warm, encouraging, conversational, clear',
      'crisp-analytical': 'Crisp, composed, precise, calm analytical cadence',
    };

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: TTS_MODEL_ID,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.slice(0, 2500),
                speechMetadata: {
                  style: styleMap[tone] ?? styleMap['calm-observatory'],
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'TTS model did not return audio data.' });
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // RAG Memories CRUD, Search, Upload & Export
  router.get('/memories', (_req: Request, res: Response) => {
    const memories = getStore().memories.map(({ embedding: _e, ...rest }) => rest);
    res.json({ memories });
  });

  router.get('/memories/export', (_req: Request, res: Response) => {
    const memories = getStore().memories.map(({ embedding: _e, ...rest }) => rest);
    res.setHeader('Content-Disposition', 'attachment; filename="aether-memories-export.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      count: memories.length,
      memories,
    });
  });

  router.post('/memories/query', async (req: Request, res: Response) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const includeUnapprovedSummaries = Boolean(req.body?.includeUnapprovedSummaries);
    const includeFictionalLore = Boolean(req.body?.includeFictionalLore);
    if (!query) return res.status(400).json({ error: 'Query text is required.' });

    const citations = await retrieveRelevantMemories(getStore(), {
      query,
      topK: 8,
      includeUnapprovedSummaries,
      includeFictionalLore,
    });
    res.json({ citations });
  });

  router.post('/memories', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const provenance: MemoryProvenance =
      body.provenance === 'user_approved' ||
      body.provenance === 'conversation_history' ||
      body.provenance === 'uploaded_document' ||
      body.provenance === 'project_info' ||
      body.provenance === 'system_summary' ||
      body.provenance === 'fictional_lore'
        ? body.provenance
        : 'user_approved';

    if (!title || !content) {
      return res.status(400).json({ error: 'Memory title and content are required.' });
    }

    const now = new Date().toISOString();
    const item: MemoryItem = {
      id: `mem-${crypto.randomUUID()}`,
      title: title.slice(0, 120),
      content: content.slice(0, 6000),
      provenance,
      tags: Array.isArray(body.tags)
        ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 10)
        : [],
      projectId: typeof body.projectId === 'string' ? body.projectId : null,
      sourceRef: typeof body.sourceRef === 'string' ? body.sourceRef : undefined,
      approved: provenance === 'system_summary' ? Boolean(body.approved) : true,
      createdAt: now,
      updatedAt: now,
    };

    await ensureMemoryEmbedding(item);

    const updated = await updateStore((s) => {
      s.memories.unshift(item);
      appendSystemMilestone(
        s,
        'task',
        'Memory Record Indexed',
        `Added "${item.title}" under provenance ${item.provenance}.`,
      );
    });

    const { embedding: _e, ...safeItem } = item;
    res.status(201).json({ memory: safeItem, systemHistory: updated.systemHistory });
  });

  router.put('/memories/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body ?? {};
    let updatedItem: MemoryItem | null = null;

    await updateStore(async (s) => {
      const target = s.memories.find((m) => m.id === id);
      if (!target) return;
      if (typeof body.title === 'string' && body.title.trim()) {
        target.title = body.title.trim().slice(0, 120);
      }
      if (typeof body.content === 'string' && body.content.trim()) {
        target.content = body.content.trim().slice(0, 6000);
        target.embedding = undefined;
      }
      if (typeof body.approved === 'boolean') {
        target.approved = body.approved;
      }
      if (Array.isArray(body.tags)) {
        target.tags = body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 10);
      }
      target.updatedAt = new Date().toISOString();
      await ensureMemoryEmbedding(target);
      updatedItem = target;
    });

    if (!updatedItem) return res.status(404).json({ error: 'Memory item not found.' });
    const { embedding: _e, ...safe } = updatedItem as MemoryItem;
    res.json({ memory: safe });
  });

  router.delete('/memories/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    let deleted = false;
    await updateStore((s) => {
      const before = s.memories.length;
      s.memories = s.memories.filter((m) => m.id !== id);
      deleted = s.memories.length < before;
    });
    if (!deleted) return res.status(404).json({ error: 'Memory item not found.' });
    res.json({ ok: true });
  });

  // Document Ingestion -> Chunk + Embed -> Provenance: uploaded_document
  router.post('/documents/upload', async (req: Request, res: Response) => {
    const filename = typeof req.body?.filename === 'string' ? req.body.filename.trim() : 'Document';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId : null;
    const tags = Array.isArray(req.body?.tags)
      ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : ['document'];

    if (!content) {
      return res.status(400).json({ error: 'Document content is empty.' });
    }

    const chunks = chunkDocumentText(content, 900).slice(0, 20);
    const now = new Date().toISOString();
    const createdItems: MemoryItem[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const item: MemoryItem = {
        id: `mem-${crypto.randomUUID()}`,
        title: chunks.length > 1 ? `${filename} (Part ${i + 1}/${chunks.length})` : filename,
        content: chunks[i],
        provenance: 'uploaded_document',
        tags,
        projectId,
        sourceRef: filename,
        approved: true,
        createdAt: now,
        updatedAt: now,
      };
      await ensureMemoryEmbedding(item);
      createdItems.push(item);
    }

    const updated = await updateStore((s) => {
      s.memories.unshift(...createdItems);
      appendSystemMilestone(
        s,
        'task',
        'Document Indexed into RAG Store',
        `Ingested "${filename}" into ${createdItems.length} searchable vector chunk(s).`,
      );
    });

    res.status(201).json({
      createdCount: createdItems.length,
      memories: createdItems.map(({ embedding: _e, ...rest }) => rest),
      systemHistory: updated.systemHistory,
    });
  });

  // Projects CRUD
  router.get('/projects', (_req: Request, res: Response) => {
    res.json({ projects: getStore().projects });
  });

  router.post('/projects', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return res.status(400).json({ error: 'Project title is required.' });

    const now = new Date().toISOString();
    const project: ProjectItem = {
      id: `proj-${crypto.randomUUID()}`,
      title: title.slice(0, 120),
      domain: typeof body.domain === 'string' ? body.domain.trim().slice(0, 80) : 'General Inquiry',
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 1200) : '',
      status:
        body.status === 'active' || body.status === 'paused' || body.status === 'completed'
          ? body.status
          : 'active',
      workspaceType:
        body.workspaceType === 'research' ||
        body.workspaceType === 'code' ||
        body.workspaceType === 'hybrid'
          ? body.workspaceType
          : 'hybrid',
      nextMilestone:
        typeof body.nextMilestone === 'string' ? body.nextMilestone.trim().slice(0, 240) : 'Define initial milestone',
      dueDate: typeof body.dueDate === 'string' ? body.dueDate.trim().slice(0, 20) : '',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 6000) : '',
      createdAt: now,
      updatedAt: now,
    };

    const updated = await updateStore((s) => {
      s.projects.unshift(project);
      if (!s.userProfile.activeProjectId) {
        s.userProfile.activeProjectId = project.id;
      }
      appendSystemMilestone(
        s,
        'task',
        'Project Workspace Created',
        `Created project "${project.title}" (${project.workspaceType}).`,
      );
    });

    res.status(201).json({ project, systemHistory: updated.systemHistory });
  });

  router.put('/projects/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body ?? {};
    let saved: ProjectItem | null = null;

    await updateStore((s) => {
      const p = s.projects.find((item) => item.id === id);
      if (!p) return;
      if (typeof body.title === 'string' && body.title.trim()) p.title = body.title.trim().slice(0, 120);
      if (typeof body.domain === 'string') p.domain = body.domain.trim().slice(0, 80);
      if (typeof body.description === 'string') p.description = body.description.trim().slice(0, 1200);
      if (body.status === 'active' || body.status === 'paused' || body.status === 'completed') {
        p.status = body.status;
      }
      if (
        body.workspaceType === 'research' ||
        body.workspaceType === 'code' ||
        body.workspaceType === 'hybrid'
      ) {
        p.workspaceType = body.workspaceType;
      }
      if (typeof body.nextMilestone === 'string') p.nextMilestone = body.nextMilestone.trim().slice(0, 240);
      if (typeof body.dueDate === 'string') p.dueDate = body.dueDate.trim().slice(0, 20);
      if (typeof body.notes === 'string') p.notes = body.notes.slice(0, 6000);
      p.updatedAt = new Date().toISOString();
      saved = p;
    });

    if (!saved) return res.status(404).json({ error: 'Project not found.' });
    res.json({ project: saved });
  });

  router.delete('/projects/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    let deleted = false;
    await updateStore((s) => {
      const before = s.projects.length;
      s.projects = s.projects.filter((p) => p.id !== id);
      deleted = s.projects.length < before;
      if (s.userProfile.activeProjectId === id) {
        s.userProfile.activeProjectId = s.projects[0]?.id ?? null;
      }
    });
    if (!deleted) return res.status(404).json({ error: 'Project not found.' });
    res.json({ ok: true });
  });

  // Routines & Daily Recommendations ("when I need to do what")
  router.get('/recommendations', (req: Request, res: Response) => {
    const now = parseClientDate(req);
    const store = getStore();
    res.json({
      recommendations: buildRecommendations(store, now),
      occasions: detectSpecialOccasions(store, now),
      timeOfDay: resolveTimeOfDay(now.getHours(), store.userProfile.dailySchedule),
    });
  });

  router.post('/routines', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return res.status(400).json({ error: 'Routine or task title is required.' });

    const routine: RoutineTask = {
      id: `routine-${crypto.randomUUID()}`,
      title: title.slice(0, 120),
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '',
      category:
        body.category === 'deep_work' ||
        body.category === 'research' ||
        body.category === 'health' ||
        body.category === 'reflection' ||
        body.category === 'personal' ||
        body.category === 'family'
          ? body.category
          : 'personal',
      timeWindow:
        body.timeWindow === 'morning' ||
        body.timeWindow === 'afternoon' ||
        body.timeWindow === 'evening' ||
        body.timeWindow === 'night' ||
        body.timeWindow === 'anytime'
          ? body.timeWindow
          : 'anytime',
      priority:
        body.priority === 'high' || body.priority === 'medium' || body.priority === 'low'
          ? body.priority
          : 'medium',
      dueDate: typeof body.dueDate === 'string' ? body.dueDate.trim().slice(0, 20) : undefined,
      projectId: typeof body.projectId === 'string' ? body.projectId : null,
      completedDates: [],
      createdAt: new Date().toISOString(),
    };

    const now = parseClientDate(req);
    const updated = await updateStore((s) => {
      s.routines.unshift(routine);
    });
    res.status(201).json({
      routine,
      recommendations: buildRecommendations(updated, now),
    });
  });

  router.put('/routines/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body ?? {};
    const now = parseClientDate(req);
    const todayStr = now.toISOString().slice(0, 10);
    let saved: RoutineTask | null = null;

    const updated = await updateStore((s) => {
      const r = s.routines.find((item) => item.id === id);
      if (!r) return;
      if (typeof body.toggleCompleteToday === 'boolean') {
        if (body.toggleCompleteToday && !r.completedDates.includes(todayStr)) {
          r.completedDates.push(todayStr);
          appendSystemMilestone(
            s,
            'task',
            `Completed Routine: ${r.title}`,
            `Marked complete for ${todayStr} (${r.timeWindow} window).`,
          );
        } else if (!body.toggleCompleteToday) {
          r.completedDates = r.completedDates.filter((d) => d !== todayStr);
        }
      }
      if (typeof body.title === 'string' && body.title.trim()) r.title = body.title.trim().slice(0, 120);
      if (typeof body.description === 'string') r.description = body.description.trim().slice(0, 400);
      if (
        body.timeWindow === 'morning' ||
        body.timeWindow === 'afternoon' ||
        body.timeWindow === 'evening' ||
        body.timeWindow === 'night' ||
        body.timeWindow === 'anytime'
      ) {
        r.timeWindow = body.timeWindow;
      }
      if (body.priority === 'high' || body.priority === 'medium' || body.priority === 'low') {
        r.priority = body.priority;
      }
      saved = r;
    });

    if (!saved) return res.status(404).json({ error: 'Routine not found.' });
    res.json({
      routine: saved,
      recommendations: buildRecommendations(updated, now),
      systemHistory: updated.systemHistory,
    });
  });

  router.delete('/routines/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const now = parseClientDate(req);
    let deleted = false;
    const updated = await updateStore((s) => {
      const before = s.routines.length;
      s.routines = s.routines.filter((r) => r.id !== id);
      deleted = s.routines.length < before;
    });
    if (!deleted) return res.status(404).json({ error: 'Routine not found.' });
    res.json({ ok: true, recommendations: buildRecommendations(updated, now) });
  });

  // Research Lab Endpoint (RAG + Google Search Grounding)
  router.post('/research/run', async (req: Request, res: Response) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const model =
      typeof req.body?.model === 'string' && AVAILABLE_MODELS.some((m) => m.id === req.body.model)
        ? req.body.model
        : DEFAULT_MODEL_ID;
    const useWebSearch = req.body?.useWebSearch !== false;

    if (!query) return res.status(400).json({ error: 'Research question is required.' });
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

    try {
      const store = getStore();
      const ragCitations = await retrieveRelevantMemories(store, { query, topK: 5 });
      const ai = getGeminiClient();

      const memoryContext =
        ragCitations.length > 0
          ? ragCitations.map((c, i) => `[M${i + 1}] (${c.sourceType}) ${c.title}: ${c.snippet}`).join('\n')
          : 'No prior stored notes matched.';

      const response = await ai.models.generateContent({
        model,
        contents: `Research Investigation Query: ${query}\n\nRelevant Stored Knowledge:\n${memoryContext}`,
        config: {
          systemInstruction:
            'You are AETHER operating inside Research Lab. Produce a rigorous, structured investigation report clearly separating: 1) Verified Findings, 2) Interpretations & Trade-offs, 3) Open Questions / Next Experiments. Cite sources honestly and admit gaps.',
          ...(useWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      const webCitations: Citation[] = [];
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const gc of chunks) {
          if (gc.web?.uri && !webCitations.some((w) => w.url === gc.web?.uri)) {
            webCitations.push({
              id: `web-${crypto.randomUUID()}`,
              title: gc.web.title || gc.web.uri,
              sourceType: 'web',
              snippet: 'Verified via Google Search grounding.',
              url: gc.web.uri,
            });
          }
        }
      }

      const updated = await updateStore((s) => {
        appendSystemMilestone(
          s,
          'task',
          'Research Lab Investigation Executed',
          `Investigated "${query.slice(0, 90)}" using ${model}${useWebSearch ? ' + Google Search' : ''}.`,
        );
      });

      res.json({
        report: response.text ?? '',
        citations: [...ragCitations, ...webCitations],
        systemHistory: updated.systemHistory,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Code Lab Endpoint
  router.post('/codelab/analyze', async (req: Request, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const objective = typeof req.body?.objective === 'string' ? req.body.objective.trim() : '';
    const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'TypeScript';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'review';
    const model =
      typeof req.body?.model === 'string' && AVAILABLE_MODELS.some((m) => m.id === req.body.model)
        ? req.body.model
        : DEFAULT_MODEL_ID;

    if (!code.trim() && !objective) {
      return res.status(400).json({ error: 'Provide code or an engineering objective.' });
    }
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

    try {
      const store = getStore();
      const ragCitations = await retrieveRelevantMemories(store, {
        query: `${objective} ${language} ${code.slice(0, 400)}`,
        topK: 4,
      });

      const activeProject =
        store.projects.find((p) => p.id === store.userProfile.activeProjectId) ?? null;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents: `Mode: ${mode}\nLanguage: ${language}\nObjective: ${objective || 'Review, diagnose, and improve this implementation'}\nActive Project: ${activeProject ? activeProject.title : 'None'}\n\nCode:\n\`\`\`${language.toLowerCase()}\n${code.slice(0, 20000)}\n\`\`\``,
        config: {
          systemInstruction:
            'You are AETHER operating inside Code Lab. Be precise, pragmatic, and honest. Identify real bugs, complexity bottlenecks, edge cases, and provide clean production-ready TypeScript/code improvements without fluff.',
        },
      });

      const updated = await updateStore((s) => {
        appendSystemMilestone(
          s,
          'task',
          'Code Lab Analysis Completed',
          `Ran ${mode} (${language}) via ${model}.`,
        );
      });

      res.json({
        analysis: response.text ?? '',
        citations: ragCitations,
        systemHistory: updated.systemHistory,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  return router;
}
