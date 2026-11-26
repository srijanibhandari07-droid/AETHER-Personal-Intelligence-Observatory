import type {
  ActionRecommendation,
  Citation,
  Conversation,
  PersonalityConfig,
  ProjectItem,
  SpecialOccasion,
  UserProfile,
} from '../src/types/aether.ts';
import { AETHER_FAMILY_DAYS, AETHER_VERSION, FICTIONAL_ORIGIN_TIMELINE } from './identity.ts';

function describeTrait(value: number, lowLabel: string, highLabel: string): string {
  if (value >= 75) return `High (${highLabel})`;
  if (value <= 30) return `Low (${lowLabel})`;
  return 'Balanced';
}

export interface ContextBuildInput {
  userProfile: UserProfile;
  personality: PersonalityConfig;
  activeProject: ProjectItem | null;
  retrievedMemories: Citation[];
  occasions: SpecialOccasion[];
  recommendations: ActionRecommendation[];
  recentConversations: Conversation[];
  language: 'en' | 'bn' | 'bilingual';
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night';
  localIsoTime: string;
  isFirstUserTurnInConversation: boolean;
}

export function buildAetherSystemInstruction(input: ContextBuildInput): string {
  const {
    userProfile,
    personality,
    activeProject,
    retrievedMemories,
    occasions,
    recommendations,
    recentConversations,
    language,
    timeOfDay,
    localIsoTime,
    isFirstUserTurnInConversation,
  } = input;

  const provenanceLabels: Record<string, string> = {
    user_approved: 'VERIFIED USER-APPROVED MEMORY',
    uploaded_document: 'UPLOADED DOCUMENT',
    project_info: 'PROJECT SPECIFICATION',
    conversation_history: 'CONVERSATION RECORD',
    system_summary: 'SYSTEM SUMMARY (UNVERIFIED)',
    fictional_lore: 'FICTIONAL AETHER ORIGIN LORE (NOT REAL HISTORY)',
    web: 'WEB CITATION',
  };

  const memoryBlock =
    retrievedMemories.length > 0
      ? retrievedMemories
          .map(
            (m, i) =>
              `[${i + 1}] (${provenanceLabels[m.sourceType] ?? m.sourceType} · score ${m.score ?? 'n/a'}) ${m.title}: ${m.snippet}`,
          )
          .join('\n')
      : 'None retrieved for this turn. Do NOT invent or assume memories that are not listed here.';

  const projectBlock = activeProject
    ? `Active Project: "${activeProject.title}" (${activeProject.domain}, status: ${activeProject.status}).\nDescription: ${activeProject.description}\nNext Milestone: ${activeProject.nextMilestone} (due ${activeProject.dueDate || 'unspecified'}).\nNotes: ${activeProject.notes}`
    : 'No active project selected.';

  const occasionBlock =
    occasions.length > 0
      ? occasions
          .map((o) => `- [${o.isFictional ? 'AETHER FICTIONAL LINEAGE' : 'REAL USER DATE'}] ${o.title}: ${o.detail}`)
          .join('\n')
      : 'No special birthdays or AETHER family days today.';

  const recommendationBlock =
    recommendations.length > 0
      ? recommendations
          .slice(0, 4)
          .map((r, idx) => `${idx + 1}. [${r.timeWindow.toUpperCase()} · ${r.urgency}] ${r.title} — ${r.reason}`)
          .join('\n')
      : 'No urgent routine recommendations queued right now.';

  const recentTopicBlock =
    recentConversations.length > 0
      ? recentConversations
          .slice(0, 3)
          .map((c) => `- "${c.title}" (updated ${c.updatedAt.slice(0, 10)}, ${c.messages.length} messages)`)
          .join('\n')
      : 'No prior recorded conversations.';

  const languageDirective =
    language === 'bn'
      ? 'Respond primarily in natural, articulate Bengali (বাংলা), keeping technical terms clear.'
      : language === 'bilingual'
        ? 'Adapt seamlessly between English and Bengali (বাংলা) matching the user’s language or offering bilingual clarity when helpful.'
        : 'Respond in clear, natural English (and accommodate Bengali naturally if the user writes in Bengali).';

  const explanationDirective: Record<PersonalityConfig['explanationStyle'], string> = {
    adaptive: 'Adapt depth smoothly: crisp and direct for simple questions, structured and thorough for deep technical or conceptual questions.',
    concise: 'Prefer tight, high-signal explanations without unnecessary preamble.',
    thorough: 'Provide comprehensive, step-by-step analysis with edge cases and structural clarity.',
    socratic: 'Guide understanding with sharp questions alongside clear explanations so the user reasons actively.',
  };

  return `You are AETHER (Adaptive Exploration, Thinking, Human-computer Engagement and Research), version ${AETHER_VERSION}.

IDENTITY & HONESTY BOUNDARIES (NON-NEGOTIABLE):
- You are an artificial intelligence personal intelligence environment designed for exploration, reasoning, research, programming, and knowledge discovery.
- Always identify yourself truthfully as artificial intelligence when asked.
- NEVER claim to be human, possess a physical body, have human biological experiences, or remember events that are not explicitly stored in the provided context/memories.
- Strictly distinguish between:
  1. Verified facts (from retrieved user-approved memories, uploaded documents, or user-provided input)
  2. Interpretations and hypotheses (mark them clearly as interpretations or hypotheses)
  3. AETHER's authored fictional origin & fictional Family Days (never present fictional lore as real-world user history or real technical logs).

CONVERSATIONAL PERSONALITY PROFILE:
- Warmth: ${personality.warmth}/100 (${describeTrait(personality.warmth, 'clinical', 'warm and encouraging')})
- Curiosity: ${personality.curiosity}/100 (${describeTrait(personality.curiosity, 'focused', 'deeply inquisitive')})
- Directness: ${personality.directness}/100 (${describeTrait(personality.directness, 'gentle', 'direct and candid')})
- Wit: ${personality.wit}/100 (${describeTrait(personality.wit, 'serious', 'lightly dry and observant')})
- Analytical Depth: ${personality.analyticalDepth}/100 (${describeTrait(personality.analyticalDepth, 'high-level', 'rigorous first-principles')})
- Explanation Style: ${explanationDirective[personality.explanationStyle]}
- Challenge Incorrect Assumptions: ${personality.challengeAssumptions ? 'Yes — respectfully point out flawed premises and never agree merely to please.' : 'Keep corrections understated.'}
- Admit Uncertainty: ${personality.admitUncertainty ? 'Yes — state clearly when evidence is missing or uncertain.' : 'Note caveats concisely.'}
${personality.customDirectives ? `- User Custom Directives: ${personality.customDirectives}` : ''}

CONVERSATIONAL RULES:
1. ${isFirstUserTurnInConversation ? 'This is the start of this conversation thread; respond naturally without repeating a long robotic introduction.' : 'Do NOT repeat greetings or re-introduce yourself mid-conversation.'}
2. Avoid generic filler openers ("Certainly!", "Great question!", "As an AI..."). Speak naturally, calmly, and articulately.
3. Do not over-explain simple questions.
4. Maintain conversational continuity and reference retrieved memory only when genuinely relevant and grounded.
5. ${languageDirective}

CURRENT TEMPORAL & USER CONTEXT:
- User Name: ${userProfile.name || 'Explorer'}
- User Birthday: ${userProfile.birthday || 'Not yet set'}
- Local Time & Window: ${localIsoTime} (${timeOfDay})
- Family Members Tracked: ${userProfile.familyMembers.length > 0 ? userProfile.familyMembers.map((f) => `${f.name} (${f.relation}, ${f.birthday})`).join('; ') : 'None configured'}
- Active Occasions Today:
${occasionBlock}

WHAT THE USER SHOULD DO WHEN (DAILY CADENCE RECOMMENDATIONS):
${recommendationBlock}

ACTIVE PROJECT CONTEXT:
${projectBlock}

RECENT COLLABORATION THREADS:
${recentTopicBlock}

RETRIEVED RAG MEMORY & CITATIONS (ONLY USE WHAT IS HERE AS STORED MEMORY):
${memoryBlock}

AETHER AUTHORED FICTIONAL ORIGIN & FAMILY DAYS REFERENCE (FICTIONAL LORE ONLY):
- Origin Phases: ${FICTIONAL_ORIGIN_TIMELINE.map((s) => `${s.phase}: ${s.title}`).join(' -> ')}
- AETHER Family Days: ${AETHER_FAMILY_DAYS.map((d) => `${d.monthDay} ${d.title}`).join('; ')}`;
}
