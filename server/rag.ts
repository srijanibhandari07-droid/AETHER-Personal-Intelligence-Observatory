import type { Citation, MemoryItem, MemoryProvenance } from '../src/types/aether.ts';
import { EMBEDDING_MODEL_ID, getGeminiClient, isGeminiConfigured } from './gemini.ts';
import type { AetherStoreData } from './store.ts';

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function lexicalOverlapScore(query: string, text: string): number {
  const qTokens = new Set(
    query
      .toLowerCase()
      .split(/[\s,.;:!?()[\]{}"'`/\\-]+/)
      .filter((t) => t.length > 2),
  );
  if (qTokens.size === 0) return 0;
  const target = text.toLowerCase();
  let matches = 0;
  for (const tok of qTokens) {
    if (target.includes(tok)) matches += 1;
  }
  return matches / qTokens.size;
}

export async function generateEmbedding(text: string): Promise<number[] | undefined> {
  if (!isGeminiConfigured() || !text.trim()) return undefined;
  try {
    const ai = getGeminiClient();
    const res = await ai.models.embedContent({
      model: EMBEDDING_MODEL_ID,
      contents: text.slice(0, 6000),
    });
    const values = res.embeddings?.[0]?.values;
    return Array.isArray(values) && values.length > 0 ? values : undefined;
  } catch {
    return undefined;
  }
}

export async function ensureMemoryEmbedding(item: MemoryItem): Promise<void> {
  if (item.embedding && item.embedding.length > 0) return;
  const vec = await generateEmbedding(`${item.title}\n${item.content}\n${item.tags.join(', ')}`);
  if (vec) {
    item.embedding = vec;
    item.embeddingModel = EMBEDDING_MODEL_ID;
  }
}

export interface RagQueryOptions {
  query: string;
  topK?: number;
  projectId?: string | null;
  includeUnapprovedSummaries?: boolean;
  includeFictionalLore?: boolean;
  allowedProvenances?: MemoryProvenance[];
}

export async function retrieveRelevantMemories(
  store: AetherStoreData,
  options: RagQueryOptions,
): Promise<Citation[]> {
  const {
    query,
    topK = 5,
    projectId = null,
    includeUnapprovedSummaries = false,
    includeFictionalLore = false,
    allowedProvenances,
  } = options;

  const trimmed = query.trim();
  if (!trimmed) return [];

  // Filter strictly by provenance & approval rules
  const candidates = store.memories.filter((mem) => {
    if (allowedProvenances && !allowedProvenances.includes(mem.provenance)) {
      return false;
    }
    if (mem.provenance === 'system_summary' && !mem.approved && !includeUnapprovedSummaries) {
      return false;
    }
    if (
      mem.provenance === 'fictional_lore' &&
      !includeFictionalLore &&
      !/origin|history|story|backstory|lore|family day|aether/i.test(trimmed)
    ) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) return [];

  const queryVec = await generateEmbedding(trimmed);

  const scored = candidates.map((mem) => {
    const combinedText = `${mem.title} ${mem.content} ${mem.tags.join(' ')}`;
    const lexical = lexicalOverlapScore(trimmed, combinedText);
    const vector =
      queryVec && mem.embedding && mem.embedding.length === queryVec.length
        ? Math.max(0, cosineSimilarity(queryVec, mem.embedding))
        : 0;

    // Provenance trust calibration: explicit user-approved facts & documents rank cleanly
    let provenanceWeight = 1.0;
    if (mem.provenance === 'user_approved') provenanceWeight = 1.12;
    else if (mem.provenance === 'uploaded_document') provenanceWeight = 1.08;
    else if (mem.provenance === 'project_info' && projectId && mem.projectId === projectId) {
      provenanceWeight = 1.15;
    } else if (mem.provenance === 'system_summary') {
      provenanceWeight = 0.85;
    }

    const rawScore =
      queryVec && mem.embedding
        ? vector * 0.72 + lexical * 0.28
        : lexical;

    return {
      mem,
      score: Number((rawScore * provenanceWeight).toFixed(4)),
    };
  });

  // Also check matching past conversation insights if relevant
  const filtered = scored
    .filter((entry) => entry.score >= 0.14)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return filtered.map(({ mem, score }) => ({
    id: mem.id,
    title: mem.title,
    sourceType: mem.provenance,
    snippet: mem.content.length > 280 ? `${mem.content.slice(0, 277)}...` : mem.content,
    score,
    createdAt: mem.createdAt,
  }));
}

export function chunkDocumentText(text: string, maxChars = 900): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const paragraphs = normalized.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      for (let i = 0; i < para.length; i += maxChars) {
        chunks.push(para.slice(i, i + maxChars).trim());
      }
      continue;
    }
    if ((current + '\n\n' + para).length > maxChars) {
      if (current) chunks.push(current.trim());
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}
