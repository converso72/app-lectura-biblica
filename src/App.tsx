import { useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpenCheck, Clock, Settings } from 'lucide-react';
import { DailyView } from './components/DailyView';
import { PendingView } from './components/PendingView';
import { EvolutionView } from './components/EvolutionView';
import { SettingsView } from './components/SettingsView';
import { BibleReader } from './components/BibleReader';
import { useReadingStore } from './hooks/useReadingStore';
import { ReaderTarget } from './types';

type Tab = 'today' | 'pending' | 'evolution' | 'settings';

export function App() {
  const {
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
  } = useReadingStore();

  const [activeTab, setActiveTab] = useState<Tab>('today');
  const [selectedDay, setSelectedDay] = useState<number>(todayPlanDay);
  const [readerTarget, setReaderTarget] = useState<ReaderTarget | null>(null);

  useEffect(() => {
    setSelectedDay(todayPlanDay);
  }, [todayPlanDay, activePlan.id]);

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

  return (
    <div className="app-shell">
      <main className="app-main">
        {activeTab === 'today' && currentDayData && (
          <DailyView
            dayData={currentDayData}
            totalDays={activePlan.days.length}
            activePlanName={activePlan.name}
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
            onOpenReader={(target) => setReaderTarget(target)}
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
            onOpenReader={(target) => setReaderTarget(target)}
            onJumpToDay={handleJumpToDay}
            onGoToday={() => handleJumpToDay(todayPlanDay)}
          />
        )}

        {activeTab === 'evolution' && (
          <EvolutionView
            plan={activePlan.days}
            planName={activePlan.name}
            progress={progress}
            todayPlanDay={todayPlanDay}
            startDate={settings.startDate}
            stats={stats}
            onJumpToDay={handleJumpToDay}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            plans={plans}
            activePlan={activePlan}
            settings={settings}
            progress={progress}
            onUpdateSettings={updateSettings}
            onSelectPlan={selectPlan}
            onAddCustomPlan={addCustomPlan}
            onDeleteCustomPlan={deleteCustomPlan}
            onResetProgress={resetProgress}
            onImportProgress={importProgress}
          />
        )}
      </main>

      {/* Bottom Navigation Bar */}
      <nav className="bottom-nav" aria-label="Navegación principal">
        <button
          type="button"
          className={`nav-item ${activeTab === 'today' ? 'active' : ''}`}
          onClick={() => setActiveTab('today')}
        >
          <BookOpenCheck size={20} />
          <span>Hoy</span>
        </button>

        <button
          type="button"
          className={`nav-item ${activeTab === 'pending' ? 'active' : ''}`}
          onClick={() => setActiveTab('pending')}
        >
          <div className="nav-icon-badge-wrap">
            <Clock size={20} />
            {totalPendingCount > 0 && (
              <span className="nav-badge">
                {totalPendingCount > 99 ? '99+' : totalPendingCount}
              </span>
            )}
          </div>
          <span>Pendientes</span>
        </button>

        <button
          type="button"
          className={`nav-item ${activeTab === 'evolution' ? 'active' : ''}`}
          onClick={() => setActiveTab('evolution')}
        >
          <BarChart3 size={20} />
          <span>Evolución</span>
        </button>

        <button
          type="button"
          className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <Settings size={20} />
          <span>Ajustes</span>
        </button>
      </nav>

      {/* Full-Screen Bible Reader */}
      {readerTarget && (
        <BibleReader
          target={readerTarget}
          version={settings.version}
          theme={settings.readerTheme}
          fontSize={settings.fontSize}
          dayProgress={progress[readerTarget.day] || {}}
          onClose={() => setReaderTarget(null)}
          onChangeVersion={(version) => updateSettings({ version })}
          onChangeTheme={(readerTheme) => updateSettings({ readerTheme })}
          onChangeFontSize={(fontSize) => updateSettings({ fontSize })}
          onToggleChapter={toggleChapter}
        />
      )}
    </div>
  );
}

export default App;
