import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Clock,
  Settings,
} from 'lucide-react';
import { DailyView } from './components/DailyView';
import { PendingView } from './components/PendingView';
import { EvolutionView } from './components/EvolutionView';
import { SettingsView } from './components/SettingsView';
import { BibleBrowserView } from './components/BibleBrowserView';
import { BibleReader } from './components/BibleReader';
import { useReadingStore } from './hooks/useReadingStore';
import { useGoogleDriveSync } from './hooks/useGoogleDriveSync';
import { useDriveFileSync } from './hooks/useDriveFileSync';
import { ReaderTarget } from './types';
import {
  hideNativeSplash,
  registerAndroidBackHandler,
  syncNativeStatusBar,
} from './utils/nativeAndroid';

type Tab = 'today' | 'pending' | 'evolution' | 'bible' | 'settings';

function useMinWidth(px: number): boolean {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= px : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [px]);

  return matches;
}

export function App() {
  const {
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
  } = useReadingStore();

  const driveSync = useGoogleDriveSync({
    localChangeTick,
    getSyncPayload,
    applySyncPayload,
  });

  const fileSync = useDriveFileSync({
    localChangeTick,
    getSyncPayload,
    applySyncPayload,
  });

  const [activeTab, setActiveTab] = useState<Tab>('today');
  const [selectedDay, setSelectedDay] = useState<number>(todayPlanDay);
  const [readerTarget, setReaderTarget] = useState<ReaderTarget | null>(null);
  const [readerExpanded, setReaderExpanded] = useState(false);

  const canSplitReader = useMinWidth(900);
  const isSplitReaderActive = Boolean(
    readerTarget && canSplitReader && !readerExpanded
  );

  const stateRef = useRef({ activeTab, readerTarget, readerExpanded });
  stateRef.current = { activeTab, readerTarget, readerExpanded };

  useEffect(() => {
    setSelectedDay(todayPlanDay);
  }, [todayPlanDay, activePlan.id]);

  // Hide native Android splash screen once the React UI is ready
  useEffect(() => {
    void hideNativeSplash();
  }, []);

  // Sync Android StatusBar color and icon contrast with current screen/theme
  useEffect(() => {
    if (readerTarget && (!canSplitReader || readerExpanded)) {
      void syncNativeStatusBar(settings.readerTheme);
    } else {
      void syncNativeStatusBar('default');
    }
  }, [readerTarget, canSplitReader, readerExpanded, settings.readerTheme]);

  // Handle Android hardware / gesture Back button naturally
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      const {
        readerTarget: currentReader,
        readerExpanded: currentExpanded,
        activeTab: currentTab,
      } = stateRef.current;

      if (currentReader) {
        if (currentExpanded) {
          setReaderExpanded(false);
        } else {
          setReaderTarget(null);
        }
        return true;
      }

      if (currentTab !== 'today') {
        setActiveTab('today');
        return true;
      }

      return false;
    });
  }, []);

  const totalPendingCount = useMemo(
    () => pendingDays.reduce((acc, g) => acc + g.pendingChapters.length, 0),
    [pendingDays]
  );

  const currentDayData =
    activePlan.days.find((d) => d.day === selectedDay) || activePlan.days[0];

  const handleJumpToDay = (day: number) => {
    setSelectedDay(day);
    setActiveTab('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenReader = (target: ReaderTarget) => {
    setReaderTarget(target);
  };

  const handleOpenFreeChapter = (
    bookId: number,
    bookName: string,
    chapter: number,
    verse?: number
  ) => {
    const section = bookId <= 39 ? 'at' : 'nt';
    setReaderTarget({
      day: 0,
      section,
      sectionTitle: 'Biblia',
      passageRef: `${bookName} ${chapter}`,
      initialChapterIndex: 0,
      freeReading: true,
      initialVerse: verse,
    });
  };

  const handleCloseReader = () => {
    setReaderTarget(null);
    setReaderExpanded(false);
  };

  const navItems: {
    id: Tab;
    label: string;
    badge?: number;
    icon: JSX.Element;
  }[] = [
    { id: 'today', label: 'Hoy', icon: <BookOpenCheck size={20} /> },
    {
      id: 'pending',
      label: 'Pendientes',
      badge: totalPendingCount,
      icon: <Clock size={20} />,
    },
    { id: 'evolution', label: 'Evolución', icon: <BarChart3 size={20} /> },
    { id: 'bible', label: 'Biblia', icon: <BookOpen size={20} /> },
    { id: 'settings', label: 'Ajustes', icon: <Settings size={20} /> },
  ];

  return (
    <div
      className={`app-shell ${isSplitReaderActive ? 'is-split-layout' : ''}`}
    >
      {/* Tablet Navigation Rail / Sidebar (>= 768px) */}
      <aside className="tablet-rail" aria-label="Navegación lateral">
        <div className="rail-brand">
          <div className="rail-brand-icon">
            <BookOpen size={20} />
          </div>
          <div className="rail-brand-text">
            <strong>Biblia 365</strong>
            <span>{activePlan.name}</span>
          </div>
        </div>

        <nav className="rail-nav" aria-label="Secciones principales">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rail-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <div className="nav-icon-badge-wrap">
                {item.icon}
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="nav-badge">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span className="rail-item-label">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="rail-footer">
          <div className="rail-progress-pill">
            <span className="rail-progress-pct">
              {stats.percentYear.toFixed(0)}%
            </span>
            <span className="rail-progress-sub">
              {stats.completedDays}/{stats.totalDays} días
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content + Optional Split Reader Pane on Tablets */}
      <div
        className={`app-workspace ${
          isSplitReaderActive ? 'has-split-reader' : ''
        }`}
      >
        <main className="app-main">
          {activeTab === 'today' && currentDayData && (
            <DailyView
              dayData={currentDayData}
              totalDays={activePlan.days.length}
              activePlanName={activePlan.name}
              sectionLabels={activePlan.sectionLabels}
              todayPlanDay={todayPlanDay}
              startDate={settings.startDate}
              version={settings.version}
              dayProgress={progress[currentDayData.day]}
              pendingDays={pendingDays}
              onSelectDay={setSelectedDay}
              onToggleChapter={toggleChapter}
              onMarkSection={markSection}
              onMarkWholeDay={markWholeDay}
              onChangeVersion={(version) => updateSettings({ version })}
              onOpenReader={handleOpenReader}
              onOpenPendingTab={() => setActiveTab('pending')}
            />
          )}

          {activeTab === 'pending' && (
            <PendingView
              pendingDays={pendingDays}
              progress={progress}
              startDate={settings.startDate}
              onToggleChapter={toggleChapter}
              onMarkWholeDay={markWholeDay}
              onOpenReader={handleOpenReader}
              onJumpToDay={handleJumpToDay}
              onGoToday={() => handleJumpToDay(todayPlanDay)}
            />
          )}

          {activeTab === 'evolution' && (
            <EvolutionView
              plan={activePlan.days}
              planName={activePlan.name}
              progress={progress}
              allPlans={plans}
              progressByPlan={progressByPlan}
              activePlanId={activePlan.id}
              todayPlanDay={todayPlanDay}
              startDate={settings.startDate}
              stats={stats}
              onJumpToDay={handleJumpToDay}
            />
          )}

          {activeTab === 'bible' && (
            <BibleBrowserView onOpenChapter={handleOpenFreeChapter} />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              plans={plans}
              activePlan={activePlan}
              settings={settings}
              progress={progress}
              progressByPlan={progressByPlan}
              highlights={highlights}
              notes={notes}
              customPlans={customPlans}
              onUpdateSettings={updateSettings}
              onSelectPlan={selectPlan}
              onAddCustomPlan={addCustomPlan}
              onDeleteCustomPlan={deleteCustomPlan}
              onResetProgress={resetProgress}
              onImportProgress={importProgress}
              onImportNotes={importNotesBatch}
              driveSync={driveSync}
              fileSync={fileSync}
            />
          )}
        </main>

        {/* Docked Tablet Split-View Reader (>= 900px and not expanded) */}
        {readerTarget && isSplitReaderActive && (
          <section className="reader-split-container" aria-label="Lector bíblico">
            <BibleReader
              target={readerTarget}
              version={settings.version}
              theme={settings.readerTheme}
              fontSize={settings.fontSize}
              dayProgress={progress[readerTarget.day] || {}}
              highlights={highlights}
              notes={notes}
              showCommentary={settings.showCommentary !== false}
              isSplitMode={true}
              isExpanded={false}
              onToggleExpand={() => setReaderExpanded(true)}
              onClose={handleCloseReader}
              onChangeVersion={(version) => updateSettings({ version })}
              onChangeTheme={(readerTheme) => updateSettings({ readerTheme })}
              onChangeFontSize={(fontSize) => updateSettings({ fontSize })}
              onToggleChapter={toggleChapter}
              onSetHighlight={setVerseHighlight}
              onSetNote={setVerseNote}
              onDeleteNote={deleteVerseNote}
              onNavigateFreeChapter={handleOpenFreeChapter}
            />
          </section>
        )}
      </div>

      {/* Smartphone Bottom Navigation Bar (< 768px) */}
      <nav className="bottom-nav" aria-label="Navegación principal">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            <div className="nav-icon-badge-wrap">
              {item.icon}
              {item.badge !== undefined && item.badge > 0 && (
                <span className="nav-badge">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </div>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Full-Screen Bible Reader (Smartphones or Expanded Tablet View) */}
      {readerTarget && !isSplitReaderActive && (
        <BibleReader
          target={readerTarget}
          version={settings.version}
          theme={settings.readerTheme}
          fontSize={settings.fontSize}
          dayProgress={progress[readerTarget.day] || {}}
          highlights={highlights}
          notes={notes}
          showCommentary={settings.showCommentary !== false}
          isSplitMode={false}
          isExpanded={canSplitReader && readerExpanded}
          onToggleExpand={
            canSplitReader ? () => setReaderExpanded(false) : undefined
          }
          onClose={handleCloseReader}
          onChangeVersion={(version) => updateSettings({ version })}
          onChangeTheme={(readerTheme) => updateSettings({ readerTheme })}
          onChangeFontSize={(fontSize) => updateSettings({ fontSize })}
          onToggleChapter={toggleChapter}
          onSetHighlight={setVerseHighlight}
          onSetNote={setVerseNote}
          onDeleteNote={deleteVerseNote}
          onNavigateFreeChapter={handleOpenFreeChapter}
        />
      )}
    </div>
  );
}

export default App;
