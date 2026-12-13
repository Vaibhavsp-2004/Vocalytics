import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BarChart3, Briefcase, Mic, Target } from 'lucide-react';
import type { CoachingSession, ImprovementPlan, UserProfile } from '../types';

export type WorkspaceTab =
  | 'overview'
  | 'coach'
  | 'interview'
  | 'faq'
  | 'analytics'
  | 'plan'
  | 'settings';

interface OverviewDashboardProps {
  userProfile: UserProfile;
  sessions: CoachingSession[];
  plan: ImprovementPlan | null;
  loading: boolean;
  onNavigate: (tab: WorkspaceTab) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  userProfile,
  sessions,
  plan,
  loading,
  onNavigate,
}) => {
  const recent = sessions.slice(0, 5);
  const overallAvg = sessions.length
    ? Math.round(sessions.reduce((a, s) => a + s.overallScore, 0) / sessions.length)
    : null;
  const wpmAvg = sessions.length
    ? Math.round(sessions.reduce((a, s) => a + s.avgWpm, 0) / sessions.length)
    : null;
  const fillerAvg = sessions.length
    ? Number(
        (sessions.reduce((a, s) => a + s.fillersPerMinute, 0) / sessions.length).toFixed(1),
      )
    : null;

  const trendData = [...sessions]
    .slice(0, 12)
    .reverse()
    .map((s, idx) => ({
      name: `#${idx + 1}`,
      score: s.overallScore,
      wpm: s.avgWpm,
    }));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Welcome back, {userProfile.displayName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Target Role: {userProfile.targetRole} · Pace Goal: {userProfile.targetWpmMin}–{userProfile.targetWpmMax} WPM
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('coach')}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Mic className="w-4 h-4" />
          <span>New Speaking Session</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Overall Communication Score</div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
            {loading ? '—' : overallAvg !== null ? `${overallAvg}/100` : 'No data'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {sessions.length} recorded sessions
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Average Speaking Pace</div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
            {loading ? '—' : wpmAvg !== null ? `${wpmAvg} WPM` : 'No data'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Target: {userProfile.targetWpmMin}–{userProfile.targetWpmMax} WPM
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Filler Frequency</div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
            {loading ? '—' : fillerAvg !== null ? `${fillerAvg}/min` : 'No data'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Goal: Fewer than 4/min
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Focus Drills</div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
            {plan ? plan.exercises.length : 0}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {plan ? 'Personalized plan ready' : 'Generate after first session'}
          </div>
        </div>
      </div>

      {/* Quick Module Access */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('coach')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-blue-500 transition-colors space-y-2"
        >
          <Mic className="w-5 h-5 text-blue-600" />
          <div className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Speaking Coach
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Practice presentations or introductions with live WPM, filler, pitch, and eye-contact telemetry.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('interview')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-blue-500 transition-colors space-y-2"
        >
          <Briefcase className="w-5 h-5 text-blue-600" />
          <div className="font-display text-base font-semibold text-slate-900 dark:text-white">
            AI Interview Studio
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Upload your resume and complete an adaptive voice interview with follow-up probes.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('faq')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-blue-500 transition-colors space-y-2"
        >
          <Target className="w-5 h-5 text-blue-600" />
          <div className="font-display text-base font-semibold text-slate-900 dark:text-white">
            FAQ Question Practice
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Record answers to common interview prompts and compare against structured frameworks.
          </p>
        </button>
      </div>

      {/* Improvement Trend + Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Score Progression
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {trendData.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#2563eb" strokeWidth={2} name="Score" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <BarChart3 className="w-6 h-6 text-slate-400" />
              <span>Your session score trajectory will appear here once you complete a practice run.</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Sessions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              View Plan
            </button>
          </div>

          {recent.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {recent.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {s.scenario}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {s.avgWpm} WPM · {s.fillersPerMinute}/min fillers
                    </div>
                  </div>
                  <div className="font-mono text-sm font-bold tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                    {s.overallScore}/100
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
              No sessions recorded yet. Start in the Speaking Coach or AI Interview Studio.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
