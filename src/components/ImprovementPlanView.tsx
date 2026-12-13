import React, { useState } from 'react';
import { CheckCircle2, Play, RefreshCw, Target } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { saveImprovementPlan } from '../services/firestoreService';
import type {
  CoachingSession,
  ExerciseCompletion,
  ImprovementPlan,
  PlanExercise,
  UserProfile,
} from '../types';

interface ImprovementPlanViewProps {
  userId: string;
  userProfile: UserProfile;
  sessions: CoachingSession[];
  plan: ImprovementPlan | null;
  exerciseLogs: ExerciseCompletion[];
  onPlanUpdated: (plan: ImprovementPlan) => void;
  onStartExercise: (ex: PlanExercise) => void;
}

export const ImprovementPlanView: React.FC<ImprovementPlanViewProps> = ({
  userId,
  userProfile,
  sessions,
  plan,
  exerciseLogs,
  onPlanUpdated,
  onStartExercise,
}) => {
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleGeneratePlan() {
    setGenerating(true);
    setErrorMsg(null);
    try {
      const sessionsSummary = sessions.slice(0, 12).map((s) => ({
        scenario: s.scenario,
        category: s.category,
        avgWpm: s.avgWpm,
        fillersPerMinute: s.fillersPerMinute,
        pitchVariationScore: s.pitchVariationScore,
        monotonyIndex: s.monotonyIndex,
        fallingEndingsPct: s.fallingEndingsPct,
        risingEndingsPct: s.risingEndingsPct,
        eyeContactPct: s.eyeContactPct,
        webcamEnabled: s.webcamEnabled,
        speechClarityScore: s.speechClarityScore,
        answerStructureScore: s.answerStructureScore,
        overallScore: s.overallScore,
      }));

      const res = await authFetch('/api/plan/generate', {
        method: 'POST',
        body: JSON.stringify({
          sessionsSummary,
          targetRole: userProfile.targetRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate improvement plan.');
      }

      const saved = await saveImprovementPlan(userId, data);
      onPlanUpdated(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate improvement plan.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Personalized Improvement Plan
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Targeted drills and weekly goals synthesized from your real speaking and interview history.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGeneratePlan}
          disabled={generating || sessions.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
          <span>{generating ? 'Analyzing History...' : plan ? 'Refresh Plan from Sessions' : 'Generate Improvement Plan'}</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-sm"
        >
          {errorMsg}
        </div>
      )}

      {sessions.length === 0 && !plan && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <Target className="w-8 h-8 text-blue-600 mx-auto" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Complete your first practice session to unlock a personalized plan
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Once at least one Speaking Coach or Interview session is recorded, Vocalytics identifies your top 3 priority metrics and builds measurable drills around them.
          </p>
        </div>
      )}

      {plan && (
        <div className="space-y-8">
          {/* Weekly Goal Summary */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              Weekly Coaching Focus
            </div>
            <p className="text-base font-medium text-slate-900 dark:text-white">
              {plan.weeklyGoalSummary}
            </p>

            {/* Top 3 Priority Areas */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {plan.focusAreas.map((fa, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-2"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Priority 0{idx + 1}
                  </div>
                  <div className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {fa.area}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    Current: {fa.currentMetric} → Target: {fa.targetMetric}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {fa.rationale}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Measurable Exercises */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Targeted Speaking & Delivery Exercises
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plan.exercises.map((ex) => {
                const logsForEx = exerciseLogs.filter((l) => l.exerciseId === ex.id);
                const passedCount = logsForEx.filter((l) => l.passed).length;

                return (
                  <div
                    key={ex.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>{ex.category} · {ex.durationMinutes} min</span>
                        <span className="font-mono tabular-nums">
                          {logsForEx.length} completed ({passedCount} on target)
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {ex.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {ex.instructions}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {ex.focusMetric}: {ex.currentBaseline} → {ex.targetValue} {ex.unit}
                      </div>

                      <button
                        type="button"
                        onClick={() => onStartExercise(ex)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Run Drill</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Exercise Completions */}
          {exerciseLogs.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Completed Exercise Log
                </h2>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {exerciseLogs.slice(0, 10).map((log) => (
                  <div key={log.id} className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm">
                    <div className="space-y-0.5">
                      <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                        <CheckCircle2
                          className={`w-4 h-4 ${
                            log.passed ? 'text-emerald-600' : 'text-amber-500'
                          }`}
                        />
                        <span>{log.exerciseTitle}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{log.notes}</div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums shrink-0">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {log.measuredValue} / {log.targetValue}
                      </div>
                      <div className={log.passed ? 'text-emerald-600' : 'text-amber-600'}>
                        {log.passed ? 'Target Met' : 'In Progress'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
