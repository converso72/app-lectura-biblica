import {
  CloudSyncPayload,
  DayChapterMap,
  HighlightsMap,
  NotesMap,
  ProgressByPlan,
  ProgressMap,
  ReadingPlan,
  SyncChapterTimestamps,
  SyncableSettings,
} from '../types';

/**
 * Merges local and remote reading states without losing progress made offline
 * on multiple devices (smartphone, tablet, web).
 *
 * Strategy:
 * - Per-chapter Last-Write-Wins using `chapterUpdatedAt` epoch ms.
 * - If only one side has a timestamp for a chapter, that timestamped edit wins.
 * - If neither has a timestamp (legacy progress), boolean OR keeps chapters read.
 * - Custom plans are unioned by `id`.
 * - Syncable settings use the newer `updatedAt` timestamp.
 */
export function mergeSyncPayloads(
  local: CloudSyncPayload,
  remote: CloudSyncPayload
): CloudSyncPayload {
  const mergedProgress: ProgressByPlan = {};
  const mergedTimestamps: SyncChapterTimestamps = {};

  const planIds = new Set<string>([
    ...Object.keys(local.progressByPlan || {}),
    ...Object.keys(remote.progressByPlan || {}),
    ...Object.keys(local.chapterUpdatedAt || {}),
    ...Object.keys(remote.chapterUpdatedAt || {}),
  ]);

  for (const planId of planIds) {
    const lPlan: ProgressMap = local.progressByPlan?.[planId] || {};
    const rPlan: ProgressMap = remote.progressByPlan?.[planId] || {};
    const lTsPlan = local.chapterUpdatedAt?.[planId] || {};
    const rTsPlan = remote.chapterUpdatedAt?.[planId] || {};

    const dayKeys = new Set<string>([
      ...Object.keys(lPlan),
      ...Object.keys(rPlan),
      ...Object.keys(lTsPlan),
      ...Object.keys(rTsPlan),
    ]);

    const outPlan: ProgressMap = {};
    const outTsPlan: Record<number, Record<string, number>> = {};

    for (const dayStr of dayKeys) {
      const day = Number(dayStr);
      if (Number.isNaN(day)) continue;

      const lDay: DayChapterMap = lPlan[day] || {};
      const rDay: DayChapterMap = rPlan[day] || {};
      const lTsDay = lTsPlan[day] || {};
      const rTsDay = rTsPlan[day] || {};

      const chKeys = new Set<string>([
        ...Object.keys(lDay),
        ...Object.keys(rDay),
        ...Object.keys(lTsDay),
        ...Object.keys(rTsDay),
      ]);

      const outDay: DayChapterMap = {};
      const outTsDay: Record<string, number> = {};

      for (const chKey of chKeys) {
        const lVal = Boolean(lDay[chKey]);
        const rVal = Boolean(rDay[chKey]);
        const lTs = typeof lTsDay[chKey] === 'number' ? lTsDay[chKey] : 0;
        const rTs = typeof rTsDay[chKey] === 'number' ? rTsDay[chKey] : 0;

        let chosenVal: boolean;
        let chosenTs: number;

        if (lTs > 0 || rTs > 0) {
          if (lTs >= rTs) {
            chosenVal = lVal;
            chosenTs = lTs;
          } else {
            chosenVal = rVal;
            chosenTs = rTs;
          }
        } else {
          chosenVal = lVal || rVal;
          chosenTs = 0;
        }

        if (chosenVal) {
          outDay[chKey] = true;
        }
        if (chosenTs > 0) {
          outTsDay[chKey] = chosenTs;
        }
      }

      if (Object.keys(outDay).length > 0) {
        outPlan[day] = outDay;
      }
      if (Object.keys(outTsDay).length > 0) {
        outTsPlan[day] = outTsDay;
      }
    }

    if (Object.keys(outPlan).length > 0) {
      mergedProgress[planId] = outPlan;
    }
    if (Object.keys(outTsPlan).length > 0) {
      mergedTimestamps[planId] = outTsPlan;
    }
  }

  // Merge custom plans by id (local + remote union)
  const planMap = new Map<string, ReadingPlan>();
  for (const p of remote.customPlans || []) {
    if (p?.id) planMap.set(p.id, p);
  }
  for (const p of local.customPlans || []) {
    if (p?.id) planMap.set(p.id, p);
  }

  // Merge syncable settings by updatedAt
  const lSetTime = local.settings?.updatedAt
    ? Date.parse(local.settings.updatedAt) || 0
    : 0;
  const rSetTime = remote.settings?.updatedAt
    ? Date.parse(remote.settings.updatedAt) || 0
    : 0;
  const mergedSettings: SyncableSettings =
    rSetTime > lSetTime ? { ...remote.settings } : { ...local.settings };

  // Merge highlights by verseKey using Last-Write-Wins (supports tombstones)
  const mergedHighlights: HighlightsMap = {};
  const hlKeys = new Set<string>([
    ...Object.keys(local.highlights || {}),
    ...Object.keys(remote.highlights || {}),
  ]);
  for (const key of hlKeys) {
    const lItem = local.highlights?.[key];
    const rItem = remote.highlights?.[key];
    if (lItem && !rItem) mergedHighlights[key] = lItem;
    else if (!lItem && rItem) mergedHighlights[key] = rItem;
    else if (lItem && rItem) {
      mergedHighlights[key] =
        (lItem.updatedAt || 0) >= (rItem.updatedAt || 0) ? lItem : rItem;
    }
  }

  // Merge notes by verseKey using Last-Write-Wins (supports tombstones)
  const mergedNotes: NotesMap = {};
  const noteKeys = new Set<string>([
    ...Object.keys(local.notes || {}),
    ...Object.keys(remote.notes || {}),
  ]);
  for (const key of noteKeys) {
    const lItem = local.notes?.[key];
    const rItem = remote.notes?.[key];
    if (lItem && !rItem) mergedNotes[key] = lItem;
    else if (!lItem && rItem) mergedNotes[key] = rItem;
    else if (lItem && rItem) {
      mergedNotes[key] =
        (lItem.updatedAt || 0) >= (rItem.updatedAt || 0) ? lItem : rItem;
    }
  }

  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    deviceId: local.deviceId,
    progressByPlan: mergedProgress,
    chapterUpdatedAt: mergedTimestamps,
    customPlans: Array.from(planMap.values()),
    settings: mergedSettings,
    highlights: mergedHighlights,
    notes: mergedNotes,
  };
}
