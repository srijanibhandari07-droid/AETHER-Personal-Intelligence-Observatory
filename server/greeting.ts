import type {
  ActionRecommendation,
  GreetingPayload,
  SpecialOccasion,
  TimeWindow,
} from '../src/types/aether.ts';
import { AETHER_FAMILY_DAYS } from './identity.ts';
import type { AetherStoreData } from './store.ts';

export const FIRST_LAUNCH_GREETING = `Hello. I'm AETHER.

This is the beginning of our shared workspace.

I'm designed to explore ideas, understand information, investigate questions and help turn possibilities into working systems.

Where shall we begin?`;

function getMonthDay(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${m}-${d}`;
}

function normalizeMonthDay(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymd) return `${ymd[2]}-${ymd[3]}`;
  const md = /^(\d{2})-(\d{2})$/.exec(trimmed);
  if (md) return `${md[1]}-${md[2]}`;
  return null;
}

export function resolveTimeOfDay(
  hour: number,
  schedule: AetherStoreData['userProfile']['dailySchedule'],
): 'morning' | 'afternoon' | 'evening' | 'night' {
  if (hour >= schedule.morningStartHour && hour < 12) return 'morning';
  if (hour >= 12 && hour < schedule.eveningStartHour) return 'afternoon';
  if (hour >= schedule.eveningStartHour && hour < schedule.nightStartHour) return 'evening';
  return 'night';
}

export function detectSpecialOccasions(
  store: AetherStoreData,
  now: Date = new Date(),
): SpecialOccasion[] {
  const todayMD = getMonthDay(now);
  const occasions: SpecialOccasion[] = [];

  const userBD = normalizeMonthDay(store.userProfile.birthday);
  if (userBD && userBD === todayMD) {
    occasions.push({
      type: 'user_birthday',
      title: `Happy Birthday, ${store.userProfile.name || 'Explorer'}`,
      detail:
        'Today is your birthday. Consider balancing any deep work with space to celebrate and rest.',
      isFictional: false,
    });
  }

  for (const member of store.userProfile.familyMembers) {
    const md = normalizeMonthDay(member.birthday);
    if (md && md === todayMD) {
      occasions.push({
        type: 'family_birthday',
        title: `${member.name}’s Birthday (${member.relation})`,
        detail: member.notes || `Remember to wish ${member.name} a warm birthday today.`,
        isFictional: false,
      });
    }
  }

  for (const afd of AETHER_FAMILY_DAYS) {
    if (afd.monthDay === todayMD) {
      occasions.push({
        type: 'aether_family_day',
        title: `AETHER Family Day: ${afd.title}`,
        detail: `${afd.greetingNote} (Authored fictional lineage)`,
        isFictional: true,
      });
    }
  }

  return occasions;
}

export function buildRecommendations(
  store: AetherStoreData,
  now: Date = new Date(),
): ActionRecommendation[] {
  const hour = now.getHours();
  const todayStr = now.toISOString().slice(0, 10);
  const timeOfDay = resolveTimeOfDay(hour, store.userProfile.dailySchedule);
  const occasions = detectSpecialOccasions(store, now);
  const recs: ActionRecommendation[] = [];

  // 1. Real Birthdays & Family Days
  for (const occ of occasions) {
    if (occ.type === 'user_birthday') {
      recs.push({
        id: `rec-bday-user`,
        title: occ.title,
        reason: 'Protect time away from heavy obligations today—keep sessions light or creative.',
        timeWindow: timeOfDay,
        urgency: 'now',
        sourceType: 'birthday',
        targetSection: 'home',
      });
    } else if (occ.type === 'family_birthday') {
      recs.push({
        id: `rec-bday-${occ.title}`,
        title: `Celebrate ${occ.title}`,
        reason: occ.detail,
        timeWindow: timeOfDay,
        urgency: 'now',
        sourceType: 'birthday',
        targetSection: 'settings',
      });
    } else if (occ.type === 'aether_family_day') {
      recs.push({
        id: `rec-afd-${occ.title}`,
        title: occ.title,
        reason: occ.detail,
        timeWindow: timeOfDay,
        urgency: 'gentle',
        sourceType: 'family_day',
        targetSection: 'history',
      });
    }
  }

  // 2. Time-window matching routines that haven't been completed today
  const pendingRoutines = store.routines.filter(
    (r) => !r.completedDates.includes(todayStr),
  );

  const windowOrder: Record<TimeWindow, number> = {
    [timeOfDay]: 0,
    anytime: 1,
    morning: 2,
    afternoon: 3,
    evening: 4,
    night: 5,
  };

  const sortedRoutines = [...pendingRoutines].sort((a, b) => {
    const wa = windowOrder[a.timeWindow] ?? 9;
    const wb = windowOrder[b.timeWindow] ?? 9;
    if (wa !== wb) return wa - wb;
    const prio = { high: 0, medium: 1, low: 2 };
    return prio[a.priority] - prio[b.priority];
  });

  for (const routine of sortedRoutines.slice(0, 3)) {
    const isNow = routine.timeWindow === timeOfDay || routine.timeWindow === 'anytime';
    const targetSection =
      routine.category === 'research'
        ? 'research'
        : routine.category === 'deep_work'
          ? 'codelab'
          : routine.category === 'reflection'
            ? 'memory'
            : 'projects';

    recs.push({
      id: `rec-routine-${routine.id}`,
      title: routine.title,
      reason: isNow
        ? `Recommended for your ${timeOfDay} window: ${routine.description}`
        : `Scheduled for ${routine.timeWindow}: ${routine.description}`,
      timeWindow: routine.timeWindow,
      urgency: isNow ? 'now' : 'upcoming',
      sourceType: 'routine',
      targetSection,
      taskId: routine.id,
      projectId: routine.projectId ?? undefined,
    });
  }

  // 3. Active / unfinished projects
  const activeProjects = store.projects.filter((p) => p.status === 'active');
  for (const proj of activeProjects.slice(0, 2)) {
    recs.push({
      id: `rec-proj-${proj.id}`,
      title: `Continue "${proj.title}"`,
      reason: `Next milestone: ${proj.nextMilestone}${proj.dueDate ? ` (target ${proj.dueDate})` : ''}.`,
      timeWindow: timeOfDay === 'night' ? 'morning' : timeOfDay,
      urgency: timeOfDay === 'night' ? 'upcoming' : 'now',
      sourceType: 'project',
      targetSection: proj.workspaceType === 'code' ? 'codelab' : proj.workspaceType === 'research' ? 'research' : 'projects',
      projectId: proj.id,
    });
  }

  // 4. Last unfinished conversation
  const latestConv = store.conversations[0];
  if (latestConv && latestConv.messages.length > 0) {
    recs.push({
      id: `rec-conv-${latestConv.id}`,
      title: `Resume "${latestConv.title}"`,
      reason: `Last active ${new Date(latestConv.updatedAt).toLocaleDateString()} with ${latestConv.messages.length} exchanges.`,
      timeWindow: timeOfDay,
      urgency: 'gentle',
      sourceType: 'conversation',
      targetSection: 'conversations',
      conversationId: latestConv.id,
    });
  }

  return recs.slice(0, 6);
}

export function buildGreeting(
  store: AetherStoreData,
  options: { now?: Date; forceRefresh?: boolean } = {},
): GreetingPayload {
  const now = options.now ?? new Date();
  const hour = now.getHours();
  const timeOfDay = resolveTimeOfDay(hour, store.userProfile.dailySchedule);
  const localTimeLabel = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const occasions = detectSpecialOccasions(store, now);

  if (!store.userProfile.greetingEnabled) {
    return {
      text: '',
      isFirstLaunch: false,
      timeOfDay,
      localTimeLabel,
      occasions,
      enabled: false,
    };
  }

  // Iconic first-launch greeting
  if (!store.userProfile.hasLaunchedBefore) {
    return {
      text: FIRST_LAUNCH_GREETING,
      isFirstLaunch: true,
      timeOfDay,
      localTimeLabel,
      occasions,
      enabled: true,
    };
  }

  const name =
    store.userProfile.name && store.userProfile.name !== 'Explorer'
      ? `, ${store.userProfile.name}`
      : '';

  const userBirthday = occasions.find((o) => o.type === 'user_birthday');
  const familyBirthday = occasions.find((o) => o.type === 'family_birthday');
  const aetherFamilyDay = occasions.find((o) => o.type === 'aether_family_day');

  const activeProject = store.projects.find(
    (p) => p.id === store.userProfile.activeProjectId && p.status === 'active',
  ) ?? store.projects.find((p) => p.status === 'active');

  const lastConv = store.conversations[0];

  const timeLeadPool: Record<typeof timeOfDay, string[]> = {
    morning: [
      `Good morning${name}. The observatory is quiet and ready for clear thinking.`,
      `Good morning${name}. A fresh morning window is open for deep exploration.`,
      `Welcome to the morning session${name}. Your workspace and memory index are standing by.`,
    ],
    afternoon: [
      `Good afternoon${name}. Your research bench and reasoning tools are ready.`,
      `Good afternoon${name}. There is still strong daylight for focused problem-solving.`,
      `Welcome back this afternoon${name}. Let's pick up the threads that matter most.`,
    ],
    evening: [
      `Good evening${name}. An ideal hour for synthesis, reflection, and connecting loose ends.`,
      `Good evening${name}. The workspace is calibrated for calm evening review.`,
      `Welcome back this evening${name}. Let's review what progressed today and clarify tomorrow.`,
    ],
    night: [
      `Good night${name}. Working late—let's keep what we do focused and gentle on your rest.`,
      `Late-night session${name}. I'm ready if you need a concise check before stepping away to sleep.`,
      `The night observatory is quiet${name}. Let's wrap up open questions cleanly so you can rest well.`,
    ],
  };

  // Pick a candidate avoiding mechanical repetition of lastGreetingHash
  const candidates = timeLeadPool[timeOfDay];
  let lead = candidates[0];
  for (const c of candidates) {
    if (c !== store.userProfile.lastGreetingHash) {
      lead = c;
      break;
    }
  }
  if (options.forceRefresh && candidates.length > 1) {
    const idx = candidates.indexOf(store.userProfile.lastGreetingHash ?? '');
    lead = candidates[(idx + 1) % candidates.length];
  }

  const parts: string[] = [];

  if (userBirthday) {
    parts.push(
      `Happy birthday${name}. May today bring clarity, warmth, and unhurried joy—I've kept your workspace calm if you only want to sketch an idea or reflect.`,
    );
  } else {
    parts.push(lead);
  }

  if (familyBirthday) {
    parts.push(`Personal note: today is ${familyBirthday.title}.`);
  }

  if (aetherFamilyDay) {
    parts.push(aetherFamilyDay.detail);
  }

  if (activeProject) {
    parts.push(
      `Your active workspace "${activeProject.title}" has a queued milestone: ${activeProject.nextMilestone}.`,
    );
  } else if (lastConv) {
    parts.push(
      `Your last conversation, "${lastConv.title}", is saved and ready whenever you want to continue.`,
    );
  }

  return {
    text: parts.join(' '),
    isFirstLaunch: false,
    timeOfDay,
    localTimeLabel,
    occasions,
    enabled: true,
  };
}
