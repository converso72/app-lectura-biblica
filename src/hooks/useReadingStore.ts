import { useCallback, useEffect, useMemo, useState } from 'react';
import readingPlanData from '../data/readingPlan.json';
import {
  AIProposal,
  AppSettings,
  DayChapterItem,
  DayChapterMap,
  ProgressByPlan,
  ProgressMap,
  ReadingDay,
  ReadingPlan,
  SectionKey,
} from '../types';
import { getAllDayChapters, getSectionChapters } from '../utils/bibleParser';
import { getPlanDayForDate, getTodayIso } from '../utils/datePlan';

const PROGRESS_BY_PLAN_KEY = 'biblia365_progress_by_plan_v1';
const LEGACY_PROGRESS_V2_KEY = 'biblia365_progress_v2';
const LEGACY_PROGRESS_V1_KEY = 'biblia365_progress_v1';
const CUSTOM_PLANS_KEY = 'biblia365_custom_plans_v1';
const SETTINGS_KEY = 'biblia365_settings_v1';

export const JULIO_PLAN_ID = 'julio-martinez';

export const JULIO_PLAN: ReadingPlan = {
  id: JULIO_PLAN_ID,
  name: 'Plan de lectura Julio Martínez',
  description: 'Plan anual completo de 365 días desde Génesis hasta Apocalipsis.',
  createdAt: '2026-01-01',
  isBuiltIn: true,
  days: readingPlanData as ReadingDay[],
};

export const SECTION_KEYS: SectionKey[] = ['at', 'nt', 'psalm', 'proverb'];

export const SECTION_LABELS: Record<SectionKey, string> = {
  at: 'Antiguo Testamento',
  nt: 'Nuevo Testamento',
  psalm: 'Salmo del día',
  proverb: 'Proverbio del día',
};

const DEFAULT_SETTINGS: AppSettings = {
  startDate: getTodayIso(),
  version: 'RV1960',
  readerTheme: 'paper',
  fontSize: 18,
  activePlanId: JULIO_PLAN_ID,
  aiProvider: 'gemini',
  aiKeys: {},
};

function loadInitialProgressByPlan(): ProgressByPlan {
  try {
    const raw = localStorage.getItem(PROGRESS_BY_PLAN_KEY);
    if (raw) return JSON.parse(raw) as ProgressByPlan;

    // Migrate v2 progress to Julio's plan
    const rawV2 = localStorage.getItem(LEGACY_PROGRESS_V2_KEY);
    if (rawV2) {
      return { [JULIO_PLAN_ID]: JSON.parse(rawV2) as ProgressMap };
    }

    // Migrate v1 progress to Julio's plan
    const rawV1 = localStorage.getItem(LEGACY_PROGRESS_V1_KEY);
    if (rawV1) {
      const v1 = JSON.parse(rawV1) as Record<number, Partial<Record<SectionKey, boolean>>>;
      const migrated: ProgressMap = {};
      for (const dayItem of JULIO_PLAN.days) {
        const oldDay = v1[dayItem.day];
        if (!oldDay) continue;
        const dayMap: DayChapterMap = {};
        for (const sec of SECTION_KEYS) {
          if (oldDay[sec] && dayItem[sec]) {
            for (const ch of getSectionChapters(sec, dayItem[sec])) {
              dayMap[ch.key] = true;
            }
          }
        }
        if (Object.keys(dayMap).length > 0) {
          migrated[dayItem.day] = dayMap;
        }
      }
      return { [JULIO_PLAN_ID]: migrated };
    }
  } catch {
    // Ignore parse errors
  }
  return {};
}

export function getDayCompletionStats(dayData: ReadingDay, dayMap?: DayChapterMap) {
  const all = getAllDayChapters(dayData);
  const total = all.length;
  if (!dayMap) return { read: 0, total, isComplete: false };
  const read = all.reduce((acc, ch) => acc + (dayMap[ch.key] ? 1 : 0), 0);
  return { read, total, isComplete: total > 0 && read === total };
}

export interface PendingDayGroup {
  dayData: ReadingDay;
  pendingChapters: DayChapterItem[];
}

export function useReadingStore() {
  const [customPlans, setCustomPlans] = useState<ReadingPlan[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PLANS_KEY);
      return raw ? (JSON.parse(raw) as ReadingPlan[]) : [];
    } catch {
      return [];
    }
  });

  const [progressByPlan, setProgressByPlan] = useState<ProgressByPlan>(loadInitialProgressByPlan);

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PLANS_KEY, JSON.stringify(customPlans));
    } catch {
      // Ignore storage errors
    }
  }, [customPlans]);

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_BY_PLAN_KEY, JSON.stringify(progressByPlan));
    } catch {
      // Ignore storage errors
    }
  }, [progressByPlan]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  const plans = useMemo(() => [JULIO_PLAN, ...customPlans], [customPlans]);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === settings.activePlanId) || JULIO_PLAN,
    [plans, settings.activePlanId]
  );

  const progress: ProgressMap = useMemo(
    () => progressByPlan[activePlan.id] || {},
    [progressByPlan, activePlan.id]
  );

  const toggleChapter = useCallback(
    (day: number, chapterKey: string, forceValue?: boolean) => {
      setProgressByPlan((prev) => {
        const planProg = prev[activePlan.id] || {};
        const dayMap = planProg[day] || {};
        const nextVal = forceValue !== undefined ? forceValue : !dayMap[chapterKey];
        const updatedDay = { ...dayMap };
        if (nextVal) {
          updatedDay[chapterKey] = true;
        } else {
          delete updatedDay[chapterKey];
        }
        return {
          ...prev,
          [activePlan.id]: {
            ...planProg,
            [day]: updatedDay,
          },
        };
      });
    },
    [activePlan.id]
  );

  const markSection = useCallback(
    (day: number, section: SectionKey, ref: string, complete: boolean) => {
      const chapters = getSectionChapters(section, ref);
      setProgressByPlan((prev) => {
        const planProg = prev[activePlan.id] || {};
        const updatedDay = { ...(planProg[day] || {}) };
        for (const ch of chapters) {
          if (complete) {
            updatedDay[ch.key] = true;
          } else {
            delete updatedDay[ch.key];
          }
        }
        return {
          ...prev,
          [activePlan.id]: {
            ...planProg,
            [day]: updatedDay,
          },
        };
      });
    },
    [activePlan.id]
  );

  const markWholeDay = useCallback(
    (day: number, complete: boolean) => {
      const dayData = activePlan.days.find((d) => d.day === day);
      if (!dayData) return;
      const all = getAllDayChapters(dayData);
      setProgressByPlan((prev) => {
        const planProg = prev[activePlan.id] || {};
        if (!complete) {
          return {
            ...prev,
            [activePlan.id]: { ...planProg, [day]: {} },
          };
        }
        const nextMap: DayChapterMap = {};
        for (const ch of all) {
          nextMap[ch.key] = true;
        }
        return {
          ...prev,
          [activePlan.id]: { ...planProg, [day]: nextMap },
        };
      });
    },
    [activePlan]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const selectPlan = useCallback((planId: string) => {
    setSettings((prev) => ({ ...prev, activePlanId: planId }));
  }, []);

  const addCustomPlan = useCallback((proposal: AIProposal, activate: boolean) => {
    const newPlan: ReadingPlan = {
      id: `ai-${Date.now()}`,
      name: proposal.planName,
      description: proposal.description,
      createdAt: getTodayIso(),
      provider: proposal.provider,
      days: proposal.days,
    };
    setCustomPlans((prev) => [newPlan, ...prev]);
    if (activate) {
      setSettings((prev) => ({ ...prev, activePlanId: newPlan.id }));
    }
    return newPlan;
  }, []);

  const deleteCustomPlan = useCallback((planId: string) => {
    setCustomPlans((prev) => prev.filter((p) => p.id !== planId));
    setSettings((prev) =>
      prev.activePlanId === planId ? { ...prev, activePlanId: JULIO_PLAN_ID } : prev
    );
  }, []);

  const resetProgress = useCallback(() => {
    setProgressByPlan((prev) => ({ ...prev, [activePlan.id]: {} }));
  }, [activePlan.id]);

  const importProgress = useCallback(
    (newProgress: ProgressMap, newSettings?: Partial<AppSettings>) => {
      setProgressByPlan((prev) => ({ ...prev, [activePlan.id]: newProgress }));
      if (newSettings) {
        setSettings((prev) => ({ ...prev, ...newSettings }));
      }
    },
    [activePlan.id]
  );

  const todayPlanDay = useMemo(
    () => getPlanDayForDate(settings.startDate, new Date(), activePlan.days.length),
    [settings.startDate, activePlan.days.length]
  );

  const pendingDays = useMemo<PendingDayGroup[]>(() => {
    const groups: PendingDayGroup[] = [];
    for (const item of activePlan.days) {
      if (item.day >= todayPlanDay) break;
      const dayMap = progress[item.day] || {};
      const all = getAllDayChapters(item);
      const pending = all.filter((ch) => !dayMap[ch.key]);
      if (pending.length > 0) {
        groups.push({ dayData: item, pendingChapters: pending });
      }
    }
    return groups;
  }, [activePlan.days, progress, todayPlanDay]);

  const stats = useMemo(() => {
    let completedDays = 0;
    let partialDays = 0;
    let atChaptersRead = 0;
    let atChaptersTotal = 0;
    let ntChaptersRead = 0;
    let ntChaptersTotal = 0;
    let psalmsRead = 0;
    let psalmsTotal = 0;
    let proverbsRead = 0;
    let proverbsTotal = 0;

    let currentStreak = 0;
    let bestStreak = 0;
    let runningStreak = 0;

    for (const item of activePlan.days) {
      const dayMap = progress[item.day] || {};
      const { read, total, isComplete } = getDayCompletionStats(item, dayMap);

      if (isComplete) {
        completedDays++;
        runningStreak++;
        if (runningStreak > bestStreak) bestStreak = runningStreak;
      } else {
        if (read > 0 && read < total) partialDays++;
        runningStreak = 0;
      }

      if (item.at) {
        const chs = getSectionChapters('at', item.at);
        atChaptersTotal += chs.length;
        for (const ch of chs) if (dayMap[ch.key]) atChaptersRead++;
      }
      if (item.nt) {
        const chs = getSectionChapters('nt', item.nt);
        ntChaptersTotal += chs.length;
        for (const ch of chs) if (dayMap[ch.key]) ntChaptersRead++;
      }
      if (item.psalm) {
        const chs = getSectionChapters('psalm', item.psalm);
        psalmsTotal += chs.length;
        for (const ch of chs) if (dayMap[ch.key]) psalmsRead++;
      }
      if (item.proverb) {
        const chs = getSectionChapters('proverb', item.proverb);
        proverbsTotal += chs.length;
        for (const ch of chs) if (dayMap[ch.key]) proverbsRead++;
      }
    }

    const todayData = activePlan.days[todayPlanDay - 1];
    const todayComplete = todayData
      ? getDayCompletionStats(todayData, progress[todayPlanDay]).isComplete
      : false;
    let checkDay = todayComplete ? todayPlanDay : todayPlanDay - 1;
    while (checkDay >= 1) {
      const d = activePlan.days[checkDay - 1];
      if (!d || !getDayCompletionStats(d, progress[checkDay]).isComplete) break;
      currentStreak++;
      checkDay--;
    }

    const totalChaptersRead =
      atChaptersRead + ntChaptersRead + psalmsRead + proverbsRead;
    const totalChaptersYear =
      atChaptersTotal + ntChaptersTotal + psalmsTotal + proverbsTotal;
    const totalDays = activePlan.days.length || 1;
    const percentYear = (completedDays / totalDays) * 100;

    return {
      totalDays,
      completedDays,
      partialDays,
      totalChaptersRead,
      totalChaptersYear,
      percentYear,
      currentStreak,
      bestStreak,
      sections: {
        at: { read: atChaptersRead, total: atChaptersTotal },
        nt: { read: ntChaptersRead, total: ntChaptersTotal },
        psalm: { read: psalmsRead, total: psalmsTotal },
        proverb: { read: proverbsRead, total: proverbsTotal },
      },
    };
  }, [activePlan.days, progress, todayPlanDay]);

  return {
    plans,
    activePlan,
    progress,
    settings,
    todayPlanDay,
    pendingDays,
    stats,
    toggleChapter,
    markSection,
    markWholeDay,
    updateSettings,
    selectPlan,
    addCustomPlan,
    deleteCustomPlan,
    resetProgress,
    importProgress,
  };
}
