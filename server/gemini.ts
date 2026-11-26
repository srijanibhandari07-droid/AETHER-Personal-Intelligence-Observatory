import { GoogleGenAI } from '@google/genai';
import type { ModelOption } from '../src/types/aether.ts';

export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    tier: 'standard',
    description: 'Balanced speed and analytical reasoning for daily exploration, synthesis, and dialogue.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    tier: 'standard',
    description: 'Ultra-low-latency model for quick notes, summaries, and lightweight tasks.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    tier: 'reasoning',
    description: 'Deep STEM, coding, and multi-step research synthesis (requires billing-enabled API key).',
    requiresPaidTier: true,
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    tier: 'reasoning',
    description: 'Maximum reasoning depth for root-cause debugging and architecture design (requires billing-enabled API key).',
    requiresPaidTier: true,
  },
];

export const DEFAULT_MODEL_ID = 'gemini-4-hydrogen';
export const EMBEDDING_MODEL_ID = 'gemini-embedding-2';
export const TTS_MODEL_ID = 'gemini-3.8-flash-lite-tts';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in the server environment. Configure it in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|403|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      message:
        'Gemini API access was rejected (invalid or missing key). Check your API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota reached or the selected model requires a billing-enabled key. Try Gemini 4 Hydrogen or check Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: `Requested Gemini model was not found (${raw}). Switch to Gemini 4 Hydrogen.`,
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected error occurred while contacting Gemini.',
  };
}
