import React, { useState } from 'react';
import { ArrowRight, Mic, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

interface LandingPageProps {
  onSignIn: () => void;
  authLoading: boolean;
  authError: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onSignIn,
  authLoading,
  authError,
  theme,
  onToggleTheme,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [sceneImgFailed, setSceneImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Vocalytics
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#capabilities"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#scoring"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Scoring Model
            </a>
            <a
              href="#privacy"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {authLoading ? 'Signing in...' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split Section */}
        <section className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-6">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Real-Time Speech · Acoustic Modulation · Resume-Aware Interviews
                </p>

                <h1
                  className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08 }}
                >
                  Speak with measured clarity in every interview
                </h1>

                <p className="text-base lg:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Vocalytics analyzes your speaking pace, filler habits, vocal modulation, sentence-end intonation, and camera eye contact in real time—then builds structured drills from your actual delivery metrics.
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-sm"
                  >
                    {authError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={authLoading}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    <span>{authLoading ? 'Connecting...' : 'Start Coaching with Google'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label="Toggle color theme"
                    className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="w-4 h-4" aria-hidden="true" />
                        <span>Light Mode</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-4 h-4" aria-hidden="true" />
                        <span>Dark Mode</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-6">
                <div>
                  <div className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    100–150
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Target WPM pace band
                  </div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    10 Hz
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Live pitch & gaze sampling
                  </div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    5 Modes
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    HR, Tech, Behavioral & more
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_coaching_studio_1797166213384.jpg"
                    alt="Professional speaker practicing with a condenser microphone and laptop in a daylight studio"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-slate-800">
                    <Mic className="w-10 h-10 text-blue-600 mb-3" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Real-Time Speaking & Interview Studio
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section
          id="capabilities"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-20"
        >
          <div className="max-w-7xl mx-auto px-6 space-y-12">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                Measured delivery analytics, not vague impressions
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300">
                Every score in Vocalytics traces back to captured audio frequencies, word-timestamped transcripts, and facial landmark geometry.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  01. Speaking Pace & Contextual Filler Detection
                </p>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Live WPM pacing and smart habit tracking
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                  Tracks your rolling 15-second words-per-minute velocity, average pause duration, and hesitation words (um, uh, like, you know, basically, actually, so, I mean)—distinguishing grammatical usage from nervous fillers.
                </p>
              </div>

              <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  02. Tone & Intonation
                </p>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Pitch range & sentence endings
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Autocorrelation pitch tracking measures vocal energy, monotony, and rising vs. falling sentence endings evaluated against your grammatical intent.
                </p>
              </div>

              <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  03. Camera Presence
                </p>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Eye-contact & head alignment
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Tracks face visibility, yaw/pitch orientation, iris gaze consistency, and look-away frequency as practical behavioral coaching indicators—never claiming emotional states.
                </p>
              </div>

              <div className="md:col-span-2 p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  04. Resume-Grounded AI Interviewer
                </p>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Adaptive technical, behavioral, and project deep-dives
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                  Upload your PDF or DOCX resume and optional job description. The interviewer asks one spoken question at a time, listens to your verbal response, probes with relevant follow-ups, and delivers a timestamped evaluation report.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works & Transparent Scoring */}
        <section id="how-it-works" className="py-20 max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                {!sceneImgFailed ? (
                  <img
                    src="/src/assets/images/interview_practice_scene_1797166213054.jpg"
                    alt="Candidate practicing a video interview with calm posture and direct webcam eye contact"
                    referrerPolicy="no-referrer"
                    onError={() => setSceneImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-8 text-sm text-slate-500">
                    Structured Interview Practice Environment
                  </div>
                )}
              </div>
            </div>

            <div id="scoring" className="lg:col-span-7 flex flex-col justify-between space-y-8">
              <div className="space-y-3">
                <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                  Transparent, configurable performance scoring
                </h2>
                <p className="text-base text-slate-600 dark:text-slate-300">
                  Your overall communication score is computed directly from measurable indicators and adjusts automatically when practicing in audio-only or presentation modes.
                </p>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                {[
                  ['Tone & Voice Modulation', '20%', 'Pitch variation, vocal energy, monotony index, sentence-end contour'],
                  ['Speaking Pace', '15%', 'Words per minute relative to scenario target band'],
                  ['Filler Word Control', '15%', 'Contextual unnecessary fillers per minute'],
                  ['Clarity & Grammar', '15%', 'Sentence construction, vocabulary precision, articulation'],
                  ['Eye Contact Consistency', '15%', 'Webcam gaze alignment percentage & look-away events'],
                  ['Answer Structure & Relevance', '15%', 'Logical flow, completeness, conciseness'],
                  ['Facial Presentation', '5%', 'Frame visibility and natural expression variation'],
                ].map(([label, weight, desc]) => (
                  <div key={label} className="py-3.5 flex items-baseline justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{desc}</div>
                    </div>
                    <div className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                      {weight}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Privacy Section */}
        <section
          id="privacy"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16"
        >
          <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Privacy-first processing by design
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Webcam frames and audio streams are processed locally in your browser without storing raw video files. You can disable camera analysis at any time and permanently delete your resumes or session history from settings.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              Open Workspace
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>Vocalytics Communication Coaching Platform</span>
          <span>Real-time speech, acoustic, and interview analytics</span>
        </div>
      </footer>
    </div>
  );
};
