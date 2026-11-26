import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type {
  AetherIdentity,
  HealthStatus,
  MemoryItem,
  ProjectItem,
} from '../../types/aether';
import { aetherApi } from '../../lib/api';

interface ObservatoryViewProps {
  identity: AetherIdentity;
  memories: MemoryItem[];
  projects: ProjectItem[];
  health: HealthStatus;
  onHealthUpdated: (h: HealthStatus) => void;
}

const PROVENANCE_COLORS: Record<string, string> = {
  user_approved: '#22d3ee',
  uploaded_document: '#38bdf8',
  project_info: '#818cf8',
  conversation_history: '#a78bfa',
  system_summary: '#94a3b8',
  fictional_lore: '#f59e0b',
};

export function ObservatoryView({
  identity,
  memories,
  projects,
  health,
  onHealthUpdated,
}: ObservatoryViewProps) {
  const [selectedNode, setSelectedNode] = useState<{
    title: string;
    detail: string;
    category: string;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const nodes = useMemo(() => {
    const items: Array<{
      id: string;
      x: number;
      y: number;
      r: number;
      color: string;
      title: string;
      detail: string;
      category: string;
    }> = [
      {
        id: 'center-aether',
        x: 360,
        y: 200,
        r: 22,
        color: '#22d3ee',
        title: 'AETHER Core',
        detail: identity.acronymExpansion,
        category: 'Intelligence Core',
      },
    ];

    const ringItems = [
      ...projects.map((p) => ({
        id: p.id,
        title: p.title,
        detail: `${p.domain} · ${p.nextMilestone}`,
        category: 'Project Workspace',
        color: '#818cf8',
      })),
      ...memories.slice(0, 14).map((m) => ({
        id: m.id,
        title: m.title,
        detail: m.content.slice(0, 220),
        category: m.provenance.replace('_', ' '),
        color: PROVENANCE_COLORS[m.provenance] || '#94a3b8',
      })),
    ];

    ringItems.forEach((item, i) => {
      const tier = i < projects.length ? 1 : 2;
      const radius = tier === 1 ? 92 : 158;
      const angle = (i / Math.max(1, ringItems.length)) * Math.PI * 2 - Math.PI / 2;
      items.push({
        id: item.id,
        x: 360 + Math.cos(angle) * radius,
        y: 200 + Math.sin(angle) * radius * 0.85,
        r: tier === 1 ? 10 : 7,
        color: item.color,
        title: item.title,
        detail: item.detail,
        category: item.category,
      });
    });

    return items;
  }, [identity.acronymExpansion, memories, projects]);

  const handleCheckHealth = async () => {
    setCheckingHealth(true);
    try {
      const h = await aetherApi.health();
      onHealthUpdated(h);
    } finally {
      setCheckingHealth(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-100">
            Knowledge Observatory
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Spatial map of indexed memories, project workspaces, capability registry, and live
            diagnostics.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCheckHealth}
          disabled={checkingHealth}
          className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#0b1120] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
          <span>Run Health Check</span>
        </button>
      </header>

      {/* Constellation Canvas + Inspector */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-800/80 bg-[#080d1a] p-4 lg:col-span-8">
          <svg
            viewBox="0 0 720 400"
            role="img"
            aria-label="Knowledge Observatory Constellation"
            className="h-auto w-full"
          >
            <circle
              cx={360}
              cy={200}
              r={92}
              fill="none"
              stroke="rgba(148,163,184,0.12)"
              strokeDasharray="3 4"
            />
            <circle
              cx={360}
              cy={200}
              r={158}
              fill="none"
              stroke="rgba(148,163,184,0.10)"
              strokeDasharray="2 5"
            />

            {nodes.slice(1).map((node) => (
              <line
                key={`edge-${node.id}`}
                x1={360}
                y1={200}
                x2={node.x}
                y2={node.y}
                stroke="rgba(103,232,249,0.16)"
                strokeWidth={1}
              />
            ))}

            {nodes.map((node) => (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={() =>
                  setSelectedNode({
                    title: node.title,
                    detail: node.detail,
                    category: node.category,
                  })
                }
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r}
                  fill={node.color}
                  fillOpacity={0.85}
                  stroke="#060913"
                  strokeWidth={2}
                />
                <text
                  x={node.x}
                  y={node.y + node.r + 13}
                  textAnchor="middle"
                  fill="#cbd5e1"
                  fontSize="10"
                  fontFamily="DM Sans, sans-serif"
                >
                  {node.title.length > 22 ? `${node.title.slice(0, 20)}…` : node.title}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="flex flex-col justify-between gap-5 rounded-xl border border-slate-800/80 bg-[#0b1120] p-5 lg:col-span-4">
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-100">Node Inspector</h2>
            {selectedNode ? (
              <div className="space-y-2">
                <p className="text-xs capitalize text-cyan-300">{selectedNode.category}</p>
                <h3 className="font-display text-base font-semibold text-white">
                  {selectedNode.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">{selectedNode.detail}</p>
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                Select any node in the Observatory graph to inspect its provenance and summary.
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-y-2.5 border-t border-slate-800/80 pt-4 text-xs">
            <dt className="text-slate-400">Server Uptime</dt>
            <dd className="text-right font-mono tabular-nums text-slate-200">
              {health.uptimeSeconds}s
            </dd>
            <dt className="text-slate-400">Indexed Vectors</dt>
            <dd className="text-right font-mono tabular-nums text-slate-200">
              {health.vectorIndexedCount} / {health.totalMemories}
            </dd>
            <dt className="text-slate-400">Conversations</dt>
            <dd className="text-right font-mono tabular-nums text-slate-200">
              {health.totalConversations}
            </dd>
            <dt className="text-slate-400">Gemini Status</dt>
            <dd
              className={`text-right font-mono ${
                health.geminiConfigured ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {health.geminiConfigured ? '● Connected' : '▲ Unavailable'}
            </dd>
          </dl>
        </div>
      </section>

      {/* Capability Registry */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Capability Registry
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {identity.capabilities.map((cap) => (
            <div
              key={cap.id}
              className="flex flex-col gap-2 rounded-lg border border-slate-800/80 bg-[#0b1120] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400">{cap.category}</span>
                <span
                  className={`font-mono text-xs ${
                    cap.status === 'operational'
                      ? 'text-emerald-400'
                      : cap.status === 'degraded'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                  }`}
                >
                  {cap.status === 'operational'
                    ? '● Operational'
                    : cap.status === 'degraded'
                      ? '▲ Fallback'
                      : '✖ Unavailable'}
                </span>
              </div>
              <h3 className="font-display text-sm font-semibold text-slate-100">{cap.name}</h3>
              <p className="text-xs leading-relaxed text-slate-300">{cap.description}</p>
              <p className="font-mono text-[11px] text-slate-400">{cap.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
