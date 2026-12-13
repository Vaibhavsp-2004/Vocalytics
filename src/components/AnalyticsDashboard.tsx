import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Mic } from 'lucide-react';
import type { CoachingSession } from '../types';
import { SessionReportView } from './SessionReportView';

interface AnalyticsDashboardProps {
  sessions: CoachingSession[];
  loading: boolean;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onNavigatePractice: () => void;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  sessions,
  loading,
  onDeleteSession,
  onNavigatePractice,
}) => {
  const [selectedSession, setSelectedSession] = useState<CoachingSession | null>(null);
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');
  const [deleting, setDeleting] = useState<boolean>(false);

  const chronological = useMemo(() => [...sessions].reverse(), [sessions]);

  const kpis = useMemo(() => {
    if (!sessions.length) return null;
    const avg = (arr: number[]) =>
      arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0;
    const webcamSessions = sessions.filter((s) => s.webcamEnabled);

    return {
      avgWpm: Math.round(avg(sessions.map((s) => s.avgWpm))),
      avgFillersPerMin: avg(sessions.map((s) => s.fillersPerMinute)),
      totalFillers: sessions.reduce((acc, s) => acc + s.fillerCount, 0),
      avgPauseSec: avg(sessions.map((s) => s.avgPauseSec)),
      avgClarity: Math.round(avg(sessions.map((s) => s.speechClarityScore))),
      avgVocalVar: Math.round(avg(sessions.map((s) => s.pitchVariationScore))),
      avgFallingPct: Math.round(avg(sessions.map((s) => s.fallingEndingsPct))),
      avgRisingPct: Math.round(avg(sessions.map((s) => s.risingEndingsPct))),
      avgEyeContact: webcamSessions.length
        ? Math.round(avg(webcamSessions.map((s) => s.eyeContactPct)))
        : null,
      avgFaceVis: webcamSessions.length
        ? Math.round(avg(webcamSessions.map((s) => s.faceVisibilityPct)))
        : null,
      avgStructure: Math.round(avg(sessions.map((s) => s.answerStructureScore))),
      avgOverall: Math.round(avg(sessions.map((s) => s.overallScore))),
    };
  }, [sessions]);

  const trendData = useMemo(
    () =>
      chronological.map((s, idx) => ({
        label: `#${idx + 1}`,
        wpm: s.avgWpm,
        fillersPerMin: s.fillersPerMinute,
        eyeContact: s.webcamEnabled ? s.eyeContactPct : null,
        modulation: s.pitchVariationScore,
        overall: s.overallScore,
      })),
    [chronological],
  );

  const categoryPerformance = useMemo(() => {
    const groups: Record<string, { sum: number; count: number }> = {};
    sessions.forEach((s) => {
      const key = s.category || 'General';
      if (!groups[key]) groups[key] = { sum: 0, count: 0 };
      groups[key].sum += s.overallScore;
      groups[key].count += 1;
    });
    return Object.entries(groups).map(([category, v]) => ({
      category: category.length > 18 ? `${category.slice(0, 16)}…` : category,
      score: Math.round(v.sum / v.count),
    }));
  }, [sessions]);

  const leftCompare = sessions.find((s) => s.id === compareLeftId) || sessions[1] || null;
  const rightCompare = sessions.find((s) => s.id === compareRightId) || sessions[0] || null;

  async function handleDelete(sessionId: string) {
    setDeleting(true);
    try {
      await onDeleteSession(sessionId);
      if (selectedSession?.id === sessionId) {
        setSelectedSession(null);
      }
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!sessions.length || !kpis) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
        <Mic className="w-8 h-8 text-blue-600 mx-auto" />
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          No recorded sessions yet
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Complete a Speaking Coach or AI Interview session to see real WPM trends, filler habit tracking, intonation telemetry, and session comparisons.
        </p>
        <button
          type="button"
          onClick={onNavigatePractice}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
        >
          <span>Start First Session</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const kpiCards = [
    { label: 'Overall Communication', value: `${kpis.avgOverall}/100` },
    { label: 'Average Speaking Pace', value: `${kpis.avgWpm} WPM` },
    { label: 'Filler Words / Min', value: `${kpis.avgFillersPerMin}/min` },
    { label: 'Total Filler Words', value: `${kpis.totalFillers}` },
    { label: 'Average Pause Duration', value: `${kpis.avgPauseSec}s` },
    { label: 'Speech Clarity', value: `${kpis.avgClarity}/100` },
    { label: 'Vocal Variation', value: `${kpis.avgVocalVar}/100` },
    { label: 'Sentence-End Intonation', value: `${kpis.avgFallingPct}% Fall · ${kpis.avgRisingPct}% Rise` },
    { label: 'Eye Contact Consistency', value: kpis.avgEyeContact !== null ? `${kpis.avgEyeContact}%` : 'Audio-Only' },
    { label: 'Face Visibility', value: kpis.avgFaceVis !== null ? `${kpis.avgFaceVis}%` : 'Audio-Only' },
    { label: 'Answer Structure & Relevance', value: `${kpis.avgStructure}/100` },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Performance Analytics
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Aggregated across {sessions.length} recorded {sessions.length === 1 ? 'session' : 'sessions'}.
        </p>
      </div>

      {/* 11 Key Performance Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {kpiCards.map((c) => (
          <div
            key={c.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{c.label}</div>
            <div className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
              {c.value}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Speaking Pace (WPM) & Overall Score Trend
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Line type="monotone" dataKey="wpm" stroke="#2563eb" strokeWidth={2} name="WPM" />
                <Line type="monotone" dataKey="overall" stroke="#16a34a" strokeWidth={2} name="Overall Score" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Filler Words / Min & Voice Modulation Trend
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Line type="monotone" dataKey="fillersPerMin" stroke="#dc2626" strokeWidth={2} name="Fillers / min" />
                <Line type="monotone" dataKey="modulation" stroke="#d97706" strokeWidth={2} name="Pitch Variation" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Eye-Contact Consistency Trend (%)
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData.filter((d) => d.eyeContact !== null)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Line type="monotone" dataKey="eyeContact" stroke="#2563eb" strokeWidth={2} name="Eye Contact %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Category-Wise Performance Comparison
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="score" fill="#2563eb" radius={[6, 6, 0, 0]} name="Avg Score" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Session-Wise Comparison */}
      {sessions.length >= 2 && leftCompare && rightCompare && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Session-Wise Comparison
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                value={leftCompare.id}
                onChange={(e) => setCompareLeftId(e.target.value)}
                aria-label="Baseline session"
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-slate-800 dark:text-slate-200"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.scenario} ({s.overallScore}/100)
                  </option>
                ))}
              </select>
              <span className="text-slate-400">vs</span>
              <select
                value={rightCompare.id}
                onChange={(e) => setCompareRightId(e.target.value)}
                aria-label="Comparison session"
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-slate-800 dark:text-slate-200"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.scenario} ({s.overallScore}/100)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 text-left font-medium">Metric</th>
                  <th className="py-2 text-right font-medium">{leftCompare.scenario}</th>
                  <th className="py-2 text-right font-medium">{rightCompare.scenario}</th>
                  <th className="py-2 text-right font-medium">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums text-xs">
                {[
                  ['Overall Score', leftCompare.overallScore, rightCompare.overallScore, 'pts'],
                  ['Speaking Pace', leftCompare.avgWpm, rightCompare.avgWpm, 'WPM'],
                  ['Fillers / Min', leftCompare.fillersPerMinute, rightCompare.fillersPerMinute, '/min'],
                  ['Pitch Variation', leftCompare.pitchVariationScore, rightCompare.pitchVariationScore, 'pts'],
                  ['Eye Contact', leftCompare.eyeContactPct, rightCompare.eyeContactPct, '%'],
                  ['Answer Structure', leftCompare.answerStructureScore, rightCompare.answerStructureScore, 'pts'],
                ].map(([label, a, b, unit]) => {
                  const delta = Number((Number(b) - Number(a)).toFixed(1));
                  return (
                    <tr key={String(label)}>
                      <td className="py-2.5 font-sans text-slate-700 dark:text-slate-300">{label}</td>
                      <td className="py-2.5 text-right text-slate-700 dark:text-slate-300">
                        {a} {unit}
                      </td>
                      <td className="py-2.5 text-right text-slate-900 dark:text-white font-semibold">
                        {b} {unit}
                      </td>
                      <td className="py-2.5 text-right text-slate-600 dark:text-slate-400">
                        {delta > 0 ? `+${delta}` : delta}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Session History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Session Reports History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
              <tr>
                <th className="px-6 py-3 text-left font-medium">Scenario</th>
                <th className="px-4 py-3 text-left font-medium">Category</th>
                <th className="px-4 py-3 text-right font-medium">WPM</th>
                <th className="px-4 py-3 text-right font-medium">Fillers/min</th>
                <th className="px-4 py-3 text-right font-medium">Eye Contact</th>
                <th className="px-4 py-3 text-right font-medium">Score</th>
                <th className="px-6 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {sessions.map((s) => (
                <tr
                  key={s.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-6 py-3 font-medium text-slate-900 dark:text-white">
                    {s.scenario}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {s.category}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {s.avgWpm}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {s.fillersPerMinute}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {s.webcamEnabled ? `${s.eyeContactPct}%` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {s.overallScore}/100
                  </td>
                  <td className="px-6 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedSession(s)}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      View Report
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Session Report */}
      {selectedSession && (
        <SessionReportView
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
          onDelete={handleDelete}
          deleting={deleting}
        />
      )}
    </div>
  );
};
