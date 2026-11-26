import { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Volume2 } from 'lucide-react';
import type {
  AetherIdentity,
  FamilyMember,
  HealthStatus,
  PersonalityConfig,
  UserProfile,
  VoiceConfig,
} from '../../types/aether';
import { listAvailableBrowserVoices, type BrowserVoiceOption } from '../../lib/voice';

interface SettingsViewProps {
  identity: AetherIdentity;
  userProfile: UserProfile;
  personality: PersonalityConfig;
  voiceConfig: VoiceConfig;
  health: HealthStatus;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onSavePersonality: (patch: Partial<PersonalityConfig>) => Promise<void>;
  onSaveVoice: (patch: Partial<VoiceConfig>) => Promise<void>;
  onTestVoice: (sampleText: string, config: VoiceConfig) => void;
}

export function SettingsView({
  identity,
  userProfile,
  personality,
  voiceConfig,
  health,
  onSaveProfile,
  onSavePersonality,
  onSaveVoice,
  onTestVoice,
}: SettingsViewProps) {
  const [profileDraft, setProfileDraft] = useState<UserProfile>(userProfile);
  const [personalityDraft, setPersonalityDraft] = useState<PersonalityConfig>(personality);
  const [voiceDraft, setVoiceDraft] = useState<VoiceConfig>(voiceConfig);
  const [browserVoices, setBrowserVoices] = useState<BrowserVoiceOption[]>([]);

  const [newFamName, setNewFamName] = useState('');
  const [newFamRelation, setNewFamRelation] = useState('Family');
  const [newFamBirthday, setNewFamBirthday] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setProfileDraft(userProfile);
  }, [userProfile]);

  useEffect(() => {
    setPersonalityDraft(personality);
  }, [personality]);

  useEffect(() => {
    setVoiceDraft(voiceConfig);
  }, [voiceConfig]);

  useEffect(() => {
    const load = () => setBrowserVoices(listAvailableBrowserVoices());
    load();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', load);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
    }
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await onSaveProfile(profileDraft);
      setNotice('User profile, birthdays, and daily schedule saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddFamilyMember = () => {
    if (!newFamName.trim() || !newFamBirthday) return;
    const next: FamilyMember = {
      id: `fam-${Date.now()}`,
      name: newFamName.trim(),
      relation: newFamRelation.trim() || 'Family',
      birthday: newFamBirthday,
    };
    setProfileDraft((prev) => ({
      ...prev,
      familyMembers: [...prev.familyMembers, next],
    }));
    setNewFamName('');
    setNewFamBirthday('');
  };

  const handleSavePersonality = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await onSavePersonality(personalityDraft);
      setNotice('Personality engine configuration saved across all models.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await onSaveVoice(voiceDraft);
      setNotice('Voice identity preferences saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-8 sm:px-8">
      <header className="border-b border-slate-800/80 pb-5">
        <h1 className="font-display text-2xl font-semibold text-slate-100">
          AETHER Profile & Settings
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Inspect AETHER’s official identity, configure your birthdays & daily rhythm, calibrate
          conversational personality, and tune English/Bengali voice identity.
        </p>
      </header>

      {notice && (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-4 py-3 text-xs text-cyan-200">
          {notice}
        </div>
      )}

      {/* Official AETHER Profile */}
      <section className="grid grid-cols-1 gap-6 rounded-xl border border-slate-800/80 bg-[#0b1120] p-6 md:grid-cols-12">
        <div className="flex flex-col items-center gap-3 md:col-span-4">
          <div className="h-44 w-44 overflow-hidden rounded-xl border border-slate-700/80 bg-[#060913]">
            <img
              src={identity.avatarUrl}
              alt="AETHER Official Astrolabe Emblem"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="text-center text-xs text-slate-400">
            <p className="font-mono text-cyan-300">{identity.version}</p>
            <p className="mt-0.5">
              Status:{' '}
              <span className={health.geminiConfigured ? 'text-emerald-400' : 'text-amber-400'}>
                {health.geminiConfigured ? 'Operational' : 'Key Required'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 md:col-span-8">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">{identity.name}</h2>
            <p className="text-xs text-cyan-300">{identity.acronymExpansion}</p>
          </div>
          <p className="text-sm leading-relaxed text-slate-300">{identity.summary}</p>
          <div className="border-t border-slate-800/80 pt-3">
            <h3 className="font-display text-xs font-semibold text-slate-200">
              Honesty & Identity Boundaries
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-300">
              {identity.corePrinciples.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* User Profile, Birthdays, Family Birthdays & Daily Schedule */}
      <form
        onSubmit={handleSaveProfile}
        className="flex flex-col gap-6 rounded-xl border border-slate-800/80 bg-[#0b1120] p-6"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              User Profile, Birthdays & Daily Schedule
            </h2>
            <p className="text-xs text-slate-400">
              Drives birthday greetings, family date reminders, and morning/night recommendations.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Profile</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-slate-300">
            <span>Your Name</span>
            <input
              type="text"
              value={profileDraft.name}
              onChange={(e) => setProfileDraft({ ...profileDraft, name: e.target.value })}
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Your Birthday</span>
            <input
              type="date"
              value={profileDraft.birthday}
              onChange={(e) => setProfileDraft({ ...profileDraft, birthday: e.target.value })}
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Default Language</span>
            <select
              value={profileDraft.preferredLanguage}
              onChange={(e) =>
                setProfileDraft({
                  ...profileDraft,
                  preferredLanguage: e.target.value as 'en' | 'bn' | 'bilingual',
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="en">English</option>
              <option value="bn">Bengali (বাংলা)</option>
              <option value="bilingual">Bilingual (English + Bengali)</option>
            </select>
          </label>
        </div>

        {/* Daily Rhythm Windows */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <label className="space-y-1 text-xs text-slate-300">
            <span>Morning Start Hour</span>
            <input
              type="number"
              min={4}
              max={11}
              value={profileDraft.dailySchedule.morningStartHour}
              onChange={(e) =>
                setProfileDraft({
                  ...profileDraft,
                  dailySchedule: {
                    ...profileDraft.dailySchedule,
                    morningStartHour: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-sm text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Focus Peak Hour</span>
            <input
              type="number"
              min={6}
              max={16}
              value={profileDraft.dailySchedule.focusPeakHour}
              onChange={(e) =>
                setProfileDraft({
                  ...profileDraft,
                  dailySchedule: {
                    ...profileDraft.dailySchedule,
                    focusPeakHour: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-sm text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Evening Start Hour</span>
            <input
              type="number"
              min={15}
              max={20}
              value={profileDraft.dailySchedule.eveningStartHour}
              onChange={(e) =>
                setProfileDraft({
                  ...profileDraft,
                  dailySchedule: {
                    ...profileDraft.dailySchedule,
                    eveningStartHour: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-sm text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Night Wind-Down Hour</span>
            <input
              type="number"
              min={19}
              max={23}
              value={profileDraft.dailySchedule.nightStartHour}
              onChange={(e) =>
                setProfileDraft({
                  ...profileDraft,
                  dailySchedule: {
                    ...profileDraft.dailySchedule,
                    nightStartHour: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-sm text-slate-100"
            />
          </label>
        </div>

        {/* Family Birthdays */}
        <div className="space-y-3 border-t border-slate-800/80 pt-4">
          <h3 className="font-display text-sm font-semibold text-slate-200">
            Family & Close Friends Birthdays
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={newFamName}
              onChange={(e) => setNewFamName(e.target.value)}
              placeholder="Name"
              className="rounded-md border border-slate-800 bg-[#060913] px-3 py-1.5 text-xs text-slate-100"
            />
            <input
              type="text"
              value={newFamRelation}
              onChange={(e) => setNewFamRelation(e.target.value)}
              placeholder="Relation (e.g., Sister)"
              className="rounded-md border border-slate-800 bg-[#060913] px-3 py-1.5 text-xs text-slate-100"
            />
            <input
              type="date"
              value={newFamBirthday}
              onChange={(e) => setNewFamBirthday(e.target.value)}
              className="rounded-md border border-slate-800 bg-[#060913] px-3 py-1.5 font-mono text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={handleAddFamilyMember}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-[#060913] px-3 py-1.5 text-xs text-cyan-200 hover:border-cyan-500/50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Family Date</span>
            </button>
          </div>

          {profileDraft.familyMembers.length > 0 && (
            <div className="divide-y divide-slate-800/60 rounded-lg border border-slate-800 bg-[#060913]">
              {profileDraft.familyMembers.map((fam) => (
                <div key={fam.id} className="flex items-center justify-between px-3 py-2 text-xs">
                  <div>
                    <span className="font-medium text-slate-200">{fam.name}</span>
                    <span className="text-slate-400"> · {fam.relation} · </span>
                    <span className="font-mono text-cyan-300">{fam.birthday}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setProfileDraft((prev) => ({
                        ...prev,
                        familyMembers: prev.familyMembers.filter((f) => f.id !== fam.id),
                      }))
                    }
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={profileDraft.greetingEnabled}
            onChange={(e) =>
              setProfileDraft({ ...profileDraft, greetingEnabled: e.target.checked })
            }
            className="h-4 w-4 accent-cyan-500"
          />
          <span>Enable time-aware & occasion greetings on Home screen</span>
        </label>
      </form>

      {/* Personality Engine */}
      <form
        onSubmit={handleSavePersonality}
        className="flex flex-col gap-5 rounded-xl border border-slate-800/80 bg-[#0b1120] p-6"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Personality Engine
            </h2>
            <p className="text-xs text-slate-400">
              Model-independent behavioral calibration applied uniformly across Gemini models.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Personality</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['warmth', 'Warmth'],
              ['curiosity', 'Curiosity'],
              ['directness', 'Directness'],
              ['wit', 'Dry Wit'],
              ['analyticalDepth', 'Analytical Depth'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="space-y-1.5 text-xs text-slate-300">
              <div className="flex justify-between">
                <span>{label}</span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {personalityDraft[key]}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={personalityDraft[key]}
                onChange={(e) =>
                  setPersonalityDraft({
                    ...personalityDraft,
                    [key]: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-500"
              />
            </label>
          ))}

          <label className="space-y-1 text-xs text-slate-300">
            <span>Explanation Style</span>
            <select
              value={personalityDraft.explanationStyle}
              onChange={(e) =>
                setPersonalityDraft({
                  ...personalityDraft,
                  explanationStyle: e.target.value as PersonalityConfig['explanationStyle'],
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100"
            >
              <option value="adaptive">Adaptive Depth</option>
              <option value="concise">Concise & Direct</option>
              <option value="thorough">Thorough & Structured</option>
              <option value="socratic">Socratic & Exploratory</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-6 text-xs text-slate-200">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={personalityDraft.challengeAssumptions}
              onChange={(e) =>
                setPersonalityDraft({
                  ...personalityDraft,
                  challengeAssumptions: e.target.checked,
                })
              }
              className="h-4 w-4 accent-cyan-500"
            />
            <span>Challenge incorrect assumptions respectfully</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={personalityDraft.admitUncertainty}
              onChange={(e) =>
                setPersonalityDraft({
                  ...personalityDraft,
                  admitUncertainty: e.target.checked,
                })
              }
              className="h-4 w-4 accent-cyan-500"
            />
            <span>Explicitly admit uncertainty when evidence is incomplete</span>
          </label>
        </div>

        <label className="space-y-1 text-xs text-slate-300">
          <span>Custom Collaboration Directives</span>
          <textarea
            rows={2}
            value={personalityDraft.customDirectives}
            onChange={(e) =>
              setPersonalityDraft({ ...personalityDraft, customDirectives: e.target.value })
            }
            placeholder="Optional persistent preferences (e.g., 'Prefer TypeScript examples with strict error handling')..."
            className="w-full rounded-md border border-slate-800 bg-[#060913] p-3 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
        </label>
      </form>

      {/* Voice Identity */}
      <form
        onSubmit={handleSaveVoice}
        className="flex flex-col gap-5 rounded-xl border border-slate-800/80 bg-[#0b1120] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Voice Identity (English & Bengali)
            </h2>
            <p className="text-xs text-slate-400">
              Configure speech synthesis provider, language, tone, speed, and interruption behavior.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onTestVoice(
                  voiceDraft.language.startsWith('bn')
                    ? 'নমস্কার, আমি এথার। আপনার গবেষণা ও চিন্তাভাবনার জন্য প্রস্তুত।'
                    : 'Hello. I am AETHER. Your observatory workspace is calibrated and ready.',
                  voiceDraft,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#060913] px-3 py-2 text-xs text-slate-200 hover:border-cyan-500/50 whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>Test Voice</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Voice</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-xs text-slate-300">
            <span>Voice Provider</span>
            <select
              value={voiceDraft.provider}
              onChange={(e) =>
                setVoiceDraft({
                  ...voiceDraft,
                  provider: e.target.value as VoiceConfig['provider'],
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100"
            >
              <option value="browser">Browser Speech Engine (Instant)</option>
              <option value="gemini-tts">Gemini Neural TTS (gemini-3.8-flash-lite-tts)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-slate-300">
            <span>Speech Language</span>
            <select
              value={voiceDraft.language}
              onChange={(e) =>
                setVoiceDraft({
                  ...voiceDraft,
                  language: e.target.value as VoiceConfig['language'],
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100"
            >
              <option value="en-US">English (en-US)</option>
              <option value="bn-BD">Bengali / বাংলা (bn-BD)</option>
              <option value="bn-IN">Bengali / বাংলা (bn-IN)</option>
            </select>
          </label>

          {voiceDraft.provider === 'gemini-tts' ? (
            <label className="space-y-1 text-xs text-slate-300">
              <span>Gemini Neural Voice</span>
              <select
                value={voiceDraft.geminiVoiceName}
                onChange={(e) =>
                  setVoiceDraft({
                    ...voiceDraft,
                    geminiVoiceName: e.target.value as VoiceConfig['geminiVoiceName'],
                  })
                }
                className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100"
              >
                <option value="Kore">Kore (Clear & Calm)</option>
                <option value="Charon">Charon (Deep & Composed)</option>
                <option value="Zephyr">Zephyr (Bright & Articulate)</option>
                <option value="Puck">Puck (Conversational)</option>
                <option value="Fenrir">Fenrir (Resonant)</option>
              </select>
            </label>
          ) : (
            <label className="space-y-1 text-xs text-slate-300">
              <span>System Voice</span>
              <select
                value={voiceDraft.browserVoiceURI}
                onChange={(e) =>
                  setVoiceDraft({ ...voiceDraft, browserVoiceURI: e.target.value })
                }
                className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100"
              >
                <option value="">Auto-Match Language</option>
                {browserVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="space-y-1 text-xs text-slate-300">
            <span>Tone Profile</span>
            <select
              value={voiceDraft.tone}
              onChange={(e) =>
                setVoiceDraft({ ...voiceDraft, tone: e.target.value as VoiceConfig['tone'] })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100"
            >
              <option value="calm-observatory">Calm Observatory</option>
              <option value="warm-mentor">Warm Mentor</option>
              <option value="crisp-analytical">Crisp Analytical</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Speaking Speed</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {voiceDraft.speed.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.45}
              step={0.05}
              value={voiceDraft.speed}
              onChange={(e) =>
                setVoiceDraft({ ...voiceDraft, speed: Number(e.target.value) })
              }
              className="w-full accent-cyan-500"
            />
          </label>

          <label className="space-y-1 text-xs text-slate-300">
            <span>Interruption Behavior</span>
            <select
              value={voiceDraft.interruptionBehavior}
              onChange={(e) =>
                setVoiceDraft({
                  ...voiceDraft,
                  interruptionBehavior: e.target.value as VoiceConfig['interruptionBehavior'],
                })
              }
              className="w-full rounded-md border border-slate-800 bg-[#060913] px-3 py-2 text-xs text-slate-100"
            >
              <option value="stop_immediately">Stop Immediately on Mic / Interrupt</option>
              <option value="pause_and_listen">Pause & Switch to Listening</option>
              <option value="ignore">Finish Current Sentence</option>
            </select>
          </label>
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={voiceDraft.autoSpeakResponses}
            onChange={(e) =>
              setVoiceDraft({ ...voiceDraft, autoSpeakResponses: e.target.checked })
            }
            className="h-4 w-4 accent-cyan-500"
          />
          <span>Automatically speak AETHER responses when chatting via voice</span>
        </label>
      </form>
    </div>
  );
}
