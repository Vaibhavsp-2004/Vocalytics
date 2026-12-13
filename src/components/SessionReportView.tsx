import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Trash2, X } from 'lucide-react';
import type { CoachingSession } from '../types';

interface SessionReportViewProps {
  session: CoachingSession;
  onClose?: () => void;
  onDelete?: (sessionId: string) => void;
  deleting?: boolean;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function scoreTone(score: number): string {
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 60) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

export const SessionReportView: React.FC<SessionReportViewProps> = ({
  session,
  onClose,
  onDelete,
  deleting = false,
}) => {
  const { report } = session;
  const sub = report?.subScores;
  const weights = report?.scoringWeights;

  const metricRows = sub
    ? [
        { label: 'Speaking Pace', score: sub.pace, weight: weights?.pace ?? 15, detail: `${session.avgWpm} WPM` },
        {
          label: 'Filler Control',
          score: sub.fillers,
          weight: weights?.fillers ?? 15,
          detail: `${session.fillersPerMinute}/min (${session.fillerCount} total)`,
        },
        {
          label: 'Tone & Modulation',
          score: sub.modulation,
          weight: weights?.modulation ?? 20,
          detail: `${session.pitchMeanHz} Hz avg · ${session.pitchVariationScore}/100 var`,
        },
        {
          label: 'Clarity & Grammar',
          score: sub.clarityGrammar,
          weight: weights?.clarityGrammar ?? 15,
          detail: `${session.speechClarityScore}/100`,
        },
        {
          label: 'Structure & Relevance',
          score: sub.structureRelevance,
          weight: weights?.structureRelevance ?? 15,
          detail: `${session.answerStructureScore}/100`,
        },
        ...(session.webcamEnabled
          ? [
              {
                label: 'Eye Contact',
                score: sub.eyeContact,
                weight: weights?.eyeContact ?? 15,
                detail: `${session.eyeContactPct}% (${session.gazeAwayCount} look-aways)`,
              },
              {
                label: 'Facial Presentation',
                score: sub.facialPresentation,
                weight: weights?.facialPresentation ?? 5,
                detail: `${session.faceVisibilityPct}% visible`,
              },
            ]
          : []),
      ]
    : [];

  const fillerEntries = Object.entries(session.fillerBreakdown || {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {session.category} · {formatSec(session.durationSec)} · {session.wordCount} words
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {session.scenario}
          </h2>
          {session.promptText && (
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
              Prompt: {session.promptText}
            </p>
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">Overall Score</div>
            <div className={`font-mono text-3xl font-bold tabular-nums ${scoreTone(session.overallScore)}`}>
              {session.overallScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </div>
          </div>

          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(session.id)}
              disabled={deleting}
              aria-label="Delete session"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Transparent Weighted Score Breakdown */}
      <div className="space-y-3">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Transparent Metric Breakdown
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {metricRows.map((m) => (
            <div
              key={m.label}
              className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{m.label}</span>
                <span className="font-mono tabular-nums">Weight {m.weight}%</span>
              </div>
              <div className={`font-mono text-xl font-bold tabular-nums ${scoreTone(m.score)}`}>
                {m.score}/100
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                {m.detail}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pacing & Pitch Timeline Chart */}
      {session.pacingTimeline && session.pacingTimeline.length > 1 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Speaking Pace & Pitch Timeline
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Shaded band indicates target 100–150 WPM conversational pace
            </span>
          </div>
          <div className="h-64 w-full border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-950/40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={session.pacingTimeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis
                  dataKey="sec"
                  tickFormatter={(v) => `${v}s`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={[0, 'auto']} />
                <Tooltip
                  formatter={(value, name) => [
                    name === 'wpm' ? `${value} WPM` : `${value} Hz`,
                    name === 'wpm' ? 'Speaking Pace' : 'Vocal Pitch',
                  ]}
                  labelFormatter={(label) => `Time: ${label}s`}
                />
                <ReferenceArea y1={100} y2={150} fill="#16a34a" fillOpacity={0.08} />
                <Line
                  type="monotone"
                  dataKey="wpm"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={false}
                  name="wpm"
                />
                <Line
                  type="monotone"
                  dataKey="pitchHz"
                  stroke="#d97706"
                  strokeWidth={1.5}
                  dot={false}
                  name="pitchHz"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Intonation, Fillers & Acoustic Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3 p-5 rounded-lg border border-slate-200 dark:border-slate-800">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Intonation & Acoustic Profile
          </h3>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Falling Endings</span>
              <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {session.fallingEndingsPct}%
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Rising Endings</span>
              <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {session.risingEndingsPct}%
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Average Pause</span>
              <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {session.avgPauseSec}s
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Monotony Index</span>
              <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {session.monotonyIndex}/100
              </div>
            </div>
          </div>
          {report?.intonationAnalysis && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
              {report.intonationAnalysis}
            </p>
          )}
        </div>

        <div className="space-y-3 p-5 rounded-lg border border-slate-200 dark:border-slate-800">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Filler Habit Breakdown
          </h3>
          {fillerEntries.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {fillerEntries.map(([word, count]) => (
                <div key={word} className="py-2 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-800 dark:text-slate-200">“{word}”</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {count} {count === 1 ? 'time' : 'times'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              Zero unnecessary filler candidates detected in this session.
            </p>
          )}
          {report?.contextualFillerNotes && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
              {report.contextualFillerNotes}
            </p>
          )}
        </div>
      </div>

      {/* Strongest & Weakest Aspects */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2.5">
          <h3 className="font-display text-base font-semibold text-emerald-700 dark:text-emerald-400">
            Strongest Aspects
          </h3>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {(report?.strongestAspects || []).map((item, i) => (
              <li key={i} className="pb-2 border-b border-slate-100 dark:border-slate-800/70">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-2.5">
          <h3 className="font-display text-base font-semibold text-amber-700 dark:text-amber-400">
            Areas to Refine
          </h3>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {(report?.weakestAspects || []).map((item, i) => (
              <li key={i} className="pb-2 border-b border-slate-100 dark:border-slate-800/70">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Timestamped Specific Feedback */}
      {session.timestampedFeedback && session.timestampedFeedback.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Timestamped Observations from Your Transcript
          </h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {session.timestampedFeedback.map((fb, idx) => (
              <div key={idx} className="p-4 space-y-1">
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatSec(fb.timeSec)} · {fb.type.replace('_', ' ')}
                </div>
                {fb.quote && (
                  <p className="text-sm italic text-slate-800 dark:text-slate-200">
                    “{fb.quote}”
                  </p>
                )}
                <p className="text-sm text-slate-600 dark:text-slate-300">{fb.note}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actionable Suggestions & Stronger Example */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Actionable Next Steps
          </h3>
          <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {(report?.suggestions || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          {report?.recommendedExercises && report.recommendedExercises.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                Recommended Drills for Next Session
              </div>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
                {report.recommendedExercises.map((ex, i) => (
                  <li key={i}>• {ex}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {report?.improvedAnswerExample && (
          <div className="space-y-2 p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Stronger Answer Structure Example
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {report.improvedAnswerExample}
            </p>
          </div>
        )}
      </div>

      {/* Verbatim Transcript */}
      <div className="space-y-2">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Full Transcript
        </h3>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-h-56 overflow-y-auto">
          {session.transcript || 'No transcript recorded.'}
        </div>
      </div>
    </div>
  );
};
