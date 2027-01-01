import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILT_IN_PLANS,
  JULIO_PLAN,
  JULIO_PLAN_ID,
} from '../data/builtInPlans';
import {
  AIProposal,
  AppSettings,
  CloudSyncPayload,
  DayChapterItem,
  DayChapterMap,
  HighlightColor,
  HighlightsMap,
  NotesMap,
  ProgressByPlan,
  ProgressMap,
  ReadingDay,
  ReadingPlan,
  SectionKey,
  SyncChapterTimestamps,
} from '../types';
import { getAllDayChapters, getSectionChapters } from '../utils/bibleParser';
import { getPlanDayForDate, getTodayIso } from '../utils/datePlan';
import { getOrCreateDeviceId } from '../utils/googleDriveSync';
import {
  mergeImportedNotes,
  ParsedImportedNote,
} from '../utils/notesImporter';

const PROGRESS_BY_PLAN_KEY = 'biblia365_progress_by_plan_v1';
const CHAPTER_TIMESTAMPS_KEY = 'biblia365_chapter_ts_v1';
const LEGACY_PROGRESS_V2_KEY = 'biblia365_progress_v2';
const LEGACY_PROGRESS_V1_KEY = 'biblia365_progress_v1';
const CUSTOM_PLANS_KEY = 'biblia365_custom_plans_v1';
const SETTINGS_KEY = 'biblia365_settings_v1';
const SETTINGS_UPDATED_AT_KEY = 'biblia365_settings_updated_at_v1';
const HIGHLIGHTS_KEY = 'biblia365_highlights_v1';
const NOTES_KEY = 'biblia365_notes_v1';

export { JULIO_PLAN_ID, JULIO_PLAN, BUILT_IN_PLANS };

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
  showCommentary: true,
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

function loadInitialChapterTimestamps(): SyncChapterTimestamps {
  try {
    const raw = localStorage.getItem(CHAPTER_TIMESTAMPS_KEY);
    return raw ? (JSON.parse(raw) as SyncChapterTimestamps) : {};
  } catch {
    return {};
  }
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

  const [chapterUpdatedAt, setChapterUpdatedAt] = useState<SyncChapterTimestamps>(
    loadInitialChapterTimestamps
  );

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [settingsUpdatedAt, setSettingsUpdatedAt] = useState<string>(() => {
    try {
      return localStorage.getItem(SETTINGS_UPDATED_AT_KEY) || new Date(0).toISOString();
    } catch {
      return new Date(0).toISOString();
    }
  });

  const [highlights, setHighlights] = useState<HighlightsMap>(() => {
    try {
      const raw = localStorage.getItem(HIGHLIGHTS_KEY);
      return raw ? (JSON.parse(raw) as HighlightsMap) : {};
    } catch {
      return {};
    }
  });

  const [notes, setNotes] = useState<NotesMap>(() => {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      return raw ? (JSON.parse(raw) as NotesMap) : {};
    } catch {
      return {};
    }
  });

  // Incremented only on local mutations (not when applying remote sync payloads)
  const [localChangeTick, setLocalChangeTick] = useState(0);

  const bumpLocalChange = useCallback(() => {
    setLocalChangeTick((t) => t + 1);
  }, []);

  // Keep refs for buildSyncPayload to always read the latest state
  const stateRef = useRef({
    progressByPlan,
    chapterUpdatedAt,
    customPlans,
    settings,
    settingsUpdatedAt,
    highlights,
    notes,
  });
  stateRef.current = {
    progressByPlan,
    chapterUpdatedAt,
    customPlans,
    settings,
    settingsUpdatedAt,
    highlights,
    notes,
  };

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
      localStorage.setItem(CHAPTER_TIMESTAMPS_KEY, JSON.stringify(chapterUpdatedAt));
    } catch {
      // Ignore storage errors
    }
  }, [chapterUpdatedAt]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_UPDATED_AT_KEY, settingsUpdatedAt);
    } catch {
      // Ignore storage errors
    }
  }, [settingsUpdatedAt]);

  useEffect(() => {
    try {
      localStorage.setItem(HIGHLIGHTS_KEY, JSON.stringify(highlights));
    } catch {
      // Ignore storage errors
    }
  }, [highlights]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage errors
    }
  }, [notes]);

  const plans = useMemo(() => [...BUILT_IN_PLANS, ...customPlans], [customPlans]);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === settings.activePlanId) || JULIO_PLAN,
    [plans, settings.activePlanId]
  );

  const progress: ProgressMap = useMemo(
    () => progressByPlan[activePlan.id] || {},
    [progressByPlan, activePlan.id]
  );

  const stampChapters = useCallback(
    (planId: string, day: number, chapterKeys: string[], ts: number) => {
      if (chapterKeys.length === 0) return;
      setChapterUpdatedAt((prev) => {
        const planTs = prev[planId] || {};
        const dayTs = { ...(planTs[day] || {}) };
        for (const k of chapterKeys) {
          dayTs[k] = ts;
        }
        return {
          ...prev,
          [planId]: {
            ...planTs,
            [day]: dayTs,
          },
        };
      });
    },
    []
  );

  const toggleChapter = useCallback(
    (day: number, chapterKey: string, forceValue?: boolean) => {
      const now = Date.now();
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
      stampChapters(activePlan.id, day, [chapterKey], now);
      bumpLocalChange();
    },
    [activePlan.id, stampChapters, bumpLocalChange]
  );

  const markSection = useCallback(
    (day: number, section: SectionKey, ref: string, complete: boolean) => {
      const chapters = getSectionChapters(section, ref);
      const now = Date.now();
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
      stampChapters(
        activePlan.id,
        day,
        chapters.map((c) => c.key),
        now
      );
      bumpLocalChange();
    },
    [activePlan.id, stampChapters, bumpLocalChange]
  );

  const markWholeDay = useCallback(
    (day: number, complete: boolean) => {
      const dayData = activePlan.days.find((d) => d.day === day);
      if (!dayData) return;
      const all = getAllDayChapters(dayData);
      const now = Date.now();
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
      stampChapters(
        activePlan.id,
        day,
        all.map((c) => c.key),
        now
      );
      bumpLocalChange();
    },
    [activePlan, stampChapters, bumpLocalChange]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      const syncRelevant =
        'startDate' in patch ||
        'version' in patch ||
        'readerTheme' in patch ||
        'fontSize' in patch ||
        'activePlanId' in patch ||
        'aiProvider' in patch;
      if (syncRelevant) {
        setSettingsUpdatedAt(new Date().toISOString());
        bumpLocalChange();
      }
    },
    [bumpLocalChange]
  );

  const selectPlan = useCallback(
    (planId: string) => {
      setSettings((prev) => ({ ...prev, activePlanId: planId }));
      setSettingsUpdatedAt(new Date().toISOString());
      bumpLocalChange();
    },
    [bumpLocalChange]
  );

  const addCustomPlan = useCallback(
    (proposal: AIProposal, activate: boolean) => {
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
        setSettingsUpdatedAt(new Date().toISOString());
      }
      bumpLocalChange();
      return newPlan;
    },
    [bumpLocalChange]
  );

  const deleteCustomPlan = useCallback(
    (planId: string) => {
      setCustomPlans((prev) => prev.filter((p) => p.id !== planId));
      setSettings((prev) =>
        prev.activePlanId === planId ? { ...prev, activePlanId: JULIO_PLAN_ID } : prev
      );
      setSettingsUpdatedAt(new Date().toISOString());
      bumpLocalChange();
    },
    [bumpLocalChange]
  );

  const resetProgress = useCallback(() => {
    const now = Date.now();
    const currentPlanProg = stateRef.current.progressByPlan[activePlan.id] || {};
    setChapterUpdatedAt((prev) => {
      const nextPlanTs: Record<number, Record<string, number>> = {
        ...(prev[activePlan.id] || {}),
      };
      for (const dayStr of Object.keys(currentPlanProg)) {
        const day = Number(dayStr);
        const dayMap = currentPlanProg[day];
        if (!dayMap) continue;
        const dayTs = { ...(nextPlanTs[day] || {}) };
        for (const k of Object.keys(dayMap)) {
          dayTs[k] = now;
        }
        nextPlanTs[day] = dayTs;
      }
      return { ...prev, [activePlan.id]: nextPlanTs };
    });
    setProgressByPlan((prev) => ({ ...prev, [activePlan.id]: {} }));
    bumpLocalChange();
  }, [activePlan.id, bumpLocalChange]);

  const setVerseHighlight = useCallback(
    (verseKey: string, color: HighlightColor | null, reference?: string) => {
      const now = Date.now();
      setHighlights((prev) => ({
        ...prev,
        [verseKey]: {
          color,
          updatedAt: now,
          reference: reference || prev[verseKey]?.reference,
        },
      }));
      bumpLocalChange();
    },
    [bumpLocalChange]
  );

  const setVerseNote = useCallback(
    (verseKey: string, text: string, reference?: string, verseText?: string) => {
      const trimmed = text.trim();
      const now = Date.now();
      if (!trimmed) {
        setNotes((prev) => ({
          ...prev,
          [verseKey]: {
            text: '',
            deleted: true,
            updatedAt: now,
            reference: reference || prev[verseKey]?.reference,
            verseText: verseText || prev[verseKey]?.verseText,
          },
        }));
      } else {
        setNotes((prev) => ({
          ...prev,
          [verseKey]: {
            text: trimmed,
            deleted: false,
            updatedAt: now,
            reference: reference || prev[verseKey]?.reference,
            verseText: verseText || prev[verseKey]?.verseText,
          },
        }));
      }
      bumpLocalChange();
    },
    [bumpLocalChange]
  );

  const deleteVerseNote = useCallback(
    (verseKey: string) => {
      const now = Date.now();
      setNotes((prev) => ({
        ...prev,
        [verseKey]: {
          text: '',
          deleted: true,
          updatedAt: now,
          reference: prev[verseKey]?.reference,
          verseText: prev[verseKey]?.verseText,
        },
      }));
      bumpLocalChange();
    },
    [bumpLocalChange]
  );

  const importNotesBatch = useCallback(
    (imported: ParsedImportedNote[], mode: 'merge' | 'replace') => {
      if (imported.length === 0) return;
      setNotes((prev) => mergeImportedNotes(prev, imported, mode));
      bumpLocalChange();
    },
    [bumpLocalChange]
  );

  const importProgress = useCallback(
    (
      newProgress: ProgressMap,
      newSettings?: Partial<AppSettings>,
      extra?: {
        highlights?: HighlightsMap;
        notes?: NotesMap;
        customPlans?: ReadingPlan[];
        progressByPlan?: ProgressByPlan;
      }
    ) => {
      const now = Date.now();
      const incomingByPlan: ProgressByPlan =
        extra?.progressByPlan && typeof extra.progressByPlan === 'object'
          ? { ...extra.progressByPlan }
          : { [activePlan.id]: newProgress };

      setProgressByPlan((prev) => ({ ...prev, ...incomingByPlan }));
      setChapterUpdatedAt((prev) => {
        const nextAll = { ...prev };
        for (const [planId, planProg] of Object.entries(incomingByPlan)) {
          if (!planProg || typeof planProg !== 'object') continue;
          const nextPlanTs: Record<number, Record<string, number>> = {
            ...(nextAll[planId] || {}),
          };
          for (const dayStr of Object.keys(planProg)) {
            const day = Number(dayStr);
            const dayMap = planProg[day];
            if (!dayMap) continue;
            const dayTs = { ...(nextPlanTs[day] || {}) };
            for (const k of Object.keys(dayMap)) {
              if (dayMap[k]) dayTs[k] = now;
            }
            nextPlanTs[day] = dayTs;
          }
          nextAll[planId] = nextPlanTs;
        }
        return nextAll;
      });
      if (newSettings) {
        setSettings((prev) => ({ ...prev, ...newSettings }));
        setSettingsUpdatedAt(new Date().toISOString());
      }
      if (extra?.highlights && typeof extra.highlights === 'object') {
        setHighlights((prev) => {
          const next = { ...prev };
          for (const [k, v] of Object.entries(extra.highlights || {})) {
            if (!next[k] || (v.updatedAt || 0) >= (next[k].updatedAt || 0)) {
              next[k] = v;
            }
          }
          return next;
        });
      }
      if (extra?.notes && typeof extra.notes === 'object') {
        setNotes((prev) => {
          const next = { ...prev };
          for (const [k, v] of Object.entries(extra.notes || {})) {
            if (!next[k] || (v.updatedAt || 0) >= (next[k].updatedAt || 0)) {
              next[k] = v;
            }
          }
          return next;
        });
      }
      if (Array.isArray(extra?.customPlans) && extra.customPlans.length > 0) {
        setCustomPlans((prev) => {
          const map = new Map<string, ReadingPlan>();
          for (const p of prev) map.set(p.id, p);
          for (const p of extra.customPlans || []) {
            if (p?.id) map.set(p.id, p);
          }
          return Array.from(map.values());
        });
      }
      bumpLocalChange();
    },
    [activePlan.id, bumpLocalChange]
  );

  const getSyncPayload = useCallback((): CloudSyncPayload => {
    const s = stateRef.current;
    return {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      deviceId: getOrCreateDeviceId(),
      progressByPlan: s.progressByPlan,
      chapterUpdatedAt: s.chapterUpdatedAt,
      customPlans: s.customPlans,
      settings: {
        startDate: s.settings.startDate,
        version: s.settings.version,
        readerTheme: s.settings.readerTheme,
        fontSize: s.settings.fontSize,
        activePlanId: s.settings.activePlanId,
        aiProvider: s.settings.aiProvider,
        updatedAt: s.settingsUpdatedAt,
      },
      highlights: s.highlights,
      notes: s.notes,
    };
  }, []);

  const applySyncPayload = useCallback((payload: CloudSyncPayload) => {
    setProgressByPlan(payload.progressByPlan || {});
    setChapterUpdatedAt(payload.chapterUpdatedAt || {});
    if (Array.isArray(payload.customPlans)) {
      setCustomPlans(payload.customPlans);
    }
    if (payload.highlights && typeof payload.highlights === 'object') {
      setHighlights(payload.highlights);
    }
    if (payload.notes && typeof payload.notes === 'object') {
      setNotes(payload.notes);
    }
    if (payload.settings) {
      setSettings((prev) => ({
        ...prev,
        startDate: payload.settings.startDate || prev.startDate,
        version: payload.settings.version || prev.version,
        readerTheme: payload.settings.readerTheme || prev.readerTheme,
        fontSize: payload.settings.fontSize || prev.fontSize,
        activePlanId: payload.settings.activePlanId || prev.activePlanId,
        aiProvider: payload.settings.aiProvider || prev.aiProvider,
      }));
      if (payload.settings.updatedAt) {
        setSettingsUpdatedAt(payload.settings.updatedAt);
      }
    }
  }, []);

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
    customPlans,
    activePlan,
    progress,
    progressByPlan,
    settings,
    highlights,
    notes,
    todayPlanDay,
    pendingDays,
    stats,
    localChangeTick,
    toggleChapter,
    markSection,
    markWholeDay,
    updateSettings,
    selectPlan,
    addCustomPlan,
    deleteCustomPlan,
    resetProgress,
    importProgress,
    setVerseHighlight,
    setVerseNote,
    deleteVerseNote,
    importNotesBatch,
    getSyncPayload,
    applySyncPayload,
  };
}
