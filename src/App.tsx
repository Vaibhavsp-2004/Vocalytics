import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  Settings,
  Sun,
  Target,
  X,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle, testConnection } from './lib/firebase';
import {
  deleteCoachingSession,
  ensureUserProfile,
  getLatestImprovementPlan,
  listExerciseLogs,
  listResumes,
  listSessions,
  updateUserProfile,
} from './services/firestoreService';
import type {
  CoachingSession,
  ExerciseCompletion,
  FaqQuestion,
  ImprovementPlan,
  PlanExercise,
  ResumeProfile,
  ThemeMode,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { OverviewDashboard, type WorkspaceTab } from './components/OverviewDashboard';
import { SpeakingCoach } from './components/SpeakingCoach';
import { InterviewStudio } from './components/InterviewStudio';
import { QuestionLibrary } from './components/QuestionLibrary';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { ImprovementPlanView } from './components/ImprovementPlanView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'coach', label: 'Speaking Coach', icon: Mic },
  { id: 'interview', label: 'AI Interview', icon: Briefcase },
  { id: 'faq', label: 'Question Library', icon: BookOpen },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'plan', label: 'Improvement Plan', icon: Target },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('vocalytics_theme') || localStorage.getItem('cadence_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<CoachingSession[]>([]);
  const [resumes, setResumes] = useState<ResumeProfile[]>([]);
  const [plan, setPlan] = useState<ImprovementPlan | null>(null);
  const [exerciseLogs, setExerciseLogs] = useState<ExerciseCompletion[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [coachPrompt, setCoachPrompt] = useState<{
    scenario: string;
    category: string;
    promptText: string;
    sessionType: 'speaking_coach' | 'faq_practice' | 'exercise';
    recommendedStructure?: string[];
    exerciseMeta?: PlanExercise;
  } | null>(null);

  // Sync Tailwind .dark class on documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('vocalytics_theme', theme);
  }, [theme]);

  // Verify Firestore connection on boot
  useEffect(() => {
    void testConnection();
  }, []);

  const loadUserData = useCallback(async (firebaseUser: User) => {
    setDataLoading(true);
    setDataError(null);
    try {
      const profile = await ensureUserProfile(firebaseUser);
      setUserProfile(profile);
      if (profile.theme === 'dark' || profile.theme === 'light') {
        setTheme(profile.theme);
      }

      const [sessList, resumeList, activePlan, logs] = await Promise.all([
        listSessions(firebaseUser.uid, 50),
        listResumes(firebaseUser.uid),
        getLatestImprovementPlan(firebaseUser.uid),
        listExerciseLogs(firebaseUser.uid),
      ]);

      setSessions(sessList);
      setResumes(resumeList);
      setPlan(activePlan);
      setExerciseLogs(logs);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void loadUserData(u);
      } else {
        setUserProfile(null);
        setSessions([]);
        setResumes([]);
        setPlan(null);
        setExerciseLogs([]);
      }
    });
    return unsubscribe;
  }, [loadUserData]);

  async function handleSignIn() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await logOut();
    setActiveTab('overview');
  }

  async function handleToggleTheme() {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user && userProfile) {
      setUserProfile({ ...userProfile, theme: next });
      try {
        await updateUserProfile(user.uid, { theme: next });
      } catch {
        // Ignore transient write error on theme toggle
      }
    }
  }

  function handlePracticeFaq(q: FaqQuestion) {
    setCoachPrompt({
      scenario: `FAQ: ${q.category}`,
      category: q.category,
      promptText: q.question,
      sessionType: 'faq_practice',
      recommendedStructure: q.recommendedStructure,
    });
    setActiveTab('coach');
  }

  function handleStartPlanExercise(ex: PlanExercise) {
    setCoachPrompt({
      scenario: ex.title,
      category: ex.category,
      promptText: ex.promptTopic,
      sessionType: 'exercise',
      recommendedStructure: [ex.instructions],
      exerciseMeta: ex,
    });
    setActiveTab('coach');
  }

  async function handleSessionSaved(saved: CoachingSession) {
    setSessions((prev) => [saved, ...prev]);
    if (user) {
      const logs = await listExerciseLogs(user.uid).catch(() => exerciseLogs);
      setExerciseLogs(logs);
    }
  }

  async function handleDeleteSession(sessionId: string) {
    if (!user) return;
    await deleteCoachingSession(user.uid, sessionId);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-sm">
        Loading Vocalytics...
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary>
        <LandingPage
          onSignIn={handleSignIn}
          authLoading={authLoading}
          authError={authError}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
      </ErrorBoundary>
    );
  }

  const activeLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Workspace';

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Desktop Sidebar (240px) */}
        <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
            <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Vocalytics
            </span>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs">
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {userProfile?.displayName || user.displayName || 'Speaker'}
              </div>
              <div className="text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Slide-Over Sidebar */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-display text-lg font-bold">Vocalytics</span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close menu"
                  className="p-1.5 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Workspace Top Bar */}
          <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-6 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                Workspace <span className="mx-1.5">/</span>
                <span className="font-medium text-slate-900 dark:text-white">{activeLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label="Toggle theme"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {activeTab !== 'coach' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('coach')}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Practice Now
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {dataError && (
              <div
                role="alert"
                className="mb-6 p-4 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-sm"
              >
                {dataError}
              </div>
            )}

            {userProfile && (
              <>
                {activeTab === 'overview' && (
                  <OverviewDashboard
                    userProfile={userProfile}
                    sessions={sessions}
                    plan={plan}
                    loading={dataLoading}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'coach' && (
                  <SpeakingCoach
                    userId={user.uid}
                    userProfile={userProfile}
                    initialPrompt={coachPrompt}
                    onSessionSaved={handleSessionSaved}
                    onClearInitialPrompt={() => setCoachPrompt(null)}
                  />
                )}

                {activeTab === 'interview' && (
                  <InterviewStudio
                    userId={user.uid}
                    userProfile={userProfile}
                    resumes={resumes}
                    onResumesChange={() => void listResumes(user.uid).then(setResumes)}
                    onSessionSaved={handleSessionSaved}
                  />
                )}

                {activeTab === 'faq' && (
                  <QuestionLibrary onPracticeQuestion={handlePracticeFaq} />
                )}

                {activeTab === 'analytics' && (
                  <AnalyticsDashboard
                    sessions={sessions}
                    loading={dataLoading}
                    onDeleteSession={handleDeleteSession}
                    onNavigatePractice={() => setActiveTab('coach')}
                  />
                )}

                {activeTab === 'plan' && (
                  <ImprovementPlanView
                    userId={user.uid}
                    userProfile={userProfile}
                    sessions={sessions}
                    plan={plan}
                    exerciseLogs={exerciseLogs}
                    onPlanUpdated={setPlan}
                    onStartExercise={handleStartPlanExercise}
                  />
                )}

                {activeTab === 'settings' && (
                  <SettingsView
                    userProfile={userProfile}
                    sessionCount={sessions.length}
                    resumeCount={resumes.length}
                    onProfileUpdated={setUserProfile}
                    onDataCleared={() => {
                      setSessions([]);
                      setResumes([]);
                      setPlan(null);
                      setExerciseLogs([]);
                    }}
                    onThemeChange={setTheme}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}
