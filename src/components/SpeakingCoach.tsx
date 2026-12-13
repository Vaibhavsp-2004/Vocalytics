import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, Square } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  SpeechAudioSession,
  detectFillersInText,
  type LiveSpeechSnapshot,
} from '../engines/speechAudioEngine';
import { VisionCoachEngine, type LiveVisionMetrics } from '../engines/visionEngine';
import { saveCoachingSession, saveExerciseLog } from '../services/firestoreService';
import type { CoachingSession, PacingPoint, PlanExercise, UserProfile } from '../types';
import { SessionReportView } from './SessionReportView';

interface SpeakingCoachProps {
  userId: string;
  userProfile: UserProfile;
  initialPrompt?: {
    scenario: string;
    category: string;
    promptText: string;
    sessionType: 'speaking_coach' | 'faq_practice' | 'exercise';
    recommendedStructure?: string[];
    exerciseMeta?: PlanExercise;
  } | null;
  onSessionSaved: (session: CoachingSession) => void;
  onClearInitialPrompt?: () => void;
}

const SCENARIOS = [
  {
    id: 'intro',
    label: 'Professional Introduction',
    guidance: 'Target 110–140 WPM. Aim for composed, steady pacing and crisp falling intonation at statement endings.',
    defaultPrompt: 'Introduce yourself to an executive panel in 60–90 seconds, highlighting your current focus and key impact.',
  },
  {
    id: 'interview',
    label: 'Job Interview Answer',
    guidance: 'Target 105–145 WPM. Keep delivery conversational and assertive, pausing briefly rather than using filler words.',
    defaultPrompt: 'Describe a complex challenge you solved recently, the trade-offs you weighed, and the measurable result.',
  },
  {
    id: 'presentation',
    label: 'Presentation & Pitch',
    guidance: 'Target 115–145 WPM. Use deliberate vocal energy variation and strong camera eye contact to engage listeners.',
    defaultPrompt: 'Pitch a product improvement or engineering proposal to stakeholders in 2 minutes.',
  },
  {
    id: 'explanation',
    label: 'Technical Explanation',
    guidance: 'Target 100–135 WPM. Controlled pacing with deliberate 0.5–1.0s pauses between logical steps.',
    defaultPrompt: 'Explain a technical system or workflow you built so a non-specialist teammate can understand how it works.',
  },
];

export const SpeakingCoach: React.FC<SpeakingCoachProps> = ({
  userId,
  userProfile,
  initialPrompt,
  onSessionSaved,
  onClearInitialPrompt,
}) => {
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('intro');
  const [customPrompt, setCustomPrompt] = useState<string>(
    initialPrompt?.promptText || SCENARIOS[0].defaultPrompt,
  );
  const [webcamEnabled, setWebcamEnabled] = useState<boolean>(userProfile.enableWebcamAnalysis);
  const [consentChecked, setConsentChecked] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [liveSpeech, setLiveSpeech] = useState<LiveSpeechSnapshot | null>(null);
  const [liveVision, setLiveVision] = useState<LiveVisionMetrics | null>(null);
  const [completedSession, setCompletedSession] = useState<CoachingSession | null>(null);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [previewActive, setPreviewActive] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const speechEngineRef = useRef<SpeechAudioSession | null>(null);
  const visionEngineRef = useRef<VisionCoachEngine | null>(null);
  const latestVisionRef = useRef<LiveVisionMetrics | null>(null);
  const timelineRef = useRef<PacingPoint[]>([]);

  useEffect(() => {
    if (initialPrompt) {
      setCustomPrompt(initialPrompt.promptText);
      setCompletedSession(null);
    }
  }, [initialPrompt]);

  useEffect(() => {
    return () => {
      cleanupStreams();
    };
  }, []);

  // Attach MediaStream to <video> and run VisionCoachEngine AFTER React mounts the <video> node
  useEffect(() => {
    let cancelled = false;
    const videoEl = videoRef.current;

    if (!activeStream || !webcamEnabled || !videoEl || (!isRecording && !previewActive)) {
      return;
    }

    videoEl.srcObject = activeStream;
    void videoEl.play().catch(() => undefined);

    const startVision = async () => {
      const visionEngine = new VisionCoachEngine();
      visionEngineRef.current = visionEngine;
      await visionEngine.init();
      if (cancelled || !videoRef.current) return;
      visionEngine.start(videoRef.current, overlayRef.current, (metrics) => {
        latestVisionRef.current = metrics;
        setLiveVision(metrics);
      });
    };

    void startVision();

    return () => {
      cancelled = true;
      visionEngineRef.current?.stop();
    };
  }, [activeStream, webcamEnabled, isRecording, previewActive]);

  function cleanupStreams() {
    visionEngineRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActiveStream(null);
    setPreviewActive(false);
  }

  const activeScenario = SCENARIOS.find((s) => s.id === selectedScenarioId) || SCENARIOS[0];
  const scenarioLabel = initialPrompt?.scenario || activeScenario.label;
  const categoryLabel = initialPrompt?.category || 'Speaking Coach';

  async function handleTogglePreview() {
    setErrorMsg(null);
    if (previewActive) {
      cleanupStreams();
      setLiveVision(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setActiveStream(stream);
      setPreviewActive(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not access camera preview: ${err.message}`
          : 'Camera permission was denied.',
      );
    }
  }

  async function handleStartSession() {
    setErrorMsg(null);
    setWarningMsg(null);
    setCompletedSession(null);

    if (!consentChecked) {
      setErrorMsg('Please confirm microphone (and optional camera) consent before starting.');
      return;
    }

    // Stop any pre-session camera preview before requesting combined audio + video stream
    cleanupStreams();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: webcamEnabled
          ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
          : false,
      });

      streamRef.current = stream;
      setActiveStream(stream);
      setIsRecording(true);

      if (!webcamEnabled) {
        latestVisionRef.current = null;
        setLiveVision(null);
      }

      const speechEngine = new SpeechAudioSession();
      speechEngineRef.current = speechEngine;
      speechEngine.start(
        stream,
        (snapshot, timeline) => {
          // Merge latest eye contact into timeline points
          if (timeline.length > 0 && latestVisionRef.current) {
            timeline[timeline.length - 1].eyeContact = latestVisionRef.current.eyeContactPct;
          }
          timelineRef.current = [...timeline];
          setLiveSpeech(snapshot);
        },
        (warn) => setWarningMsg(warn),
      );
    } catch (err) {
      cleanupStreams();
      setIsRecording(false);
      setErrorMsg(
        err instanceof Error
          ? `Could not access microphone/camera: ${err.message}`
          : 'Microphone or camera access was denied.',
      );
    }
  }

  async function blobToBase64(blob: Blob): Promise<string> {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  async function handleStopSession() {
    if (!speechEngineRef.current) return;
    setIsRecording(false);
    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      const speechSnap = liveSpeech;
      const visionSnap = latestVisionRef.current;
      const stopped = await speechEngineRef.current.stop();
      cleanupStreams();

      let finalTranscript = stopped.transcript.trim();
      let wordTimestamps = stopped.wordTimestamps;

      // If browser SpeechRecognition returned empty/short text, run Gemini 3.5 Transcribe on recorded audio
      if (finalTranscript.split(/\s+/).filter(Boolean).length < 4 && stopped.audioBlob) {
        try {
          const base64Audio = await blobToBase64(stopped.audioBlob);
          const transRes = await authFetch('/api/audio/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audioBase64: base64Audio,
              mimeType: stopped.audioBlob.type || 'audio/webm',
            }),
          });
          if (transRes.ok) {
            const transJson = await transRes.json();
            if (transJson.transcript) {
              finalTranscript = transJson.transcript;
            }
          }
        } catch {
          // Proceed with whatever transcript was captured
        }
      }

      const words = finalTranscript ? finalTranscript.split(/\s+/).filter(Boolean) : [];
      const durationSec = Math.max(1, Math.round(speechSnap?.elapsedSec || 1));
      const wordCount = words.length;

      if (wordCount < 3) {
        setIsAnalyzing(false);
        setErrorMsg(
          'Too few words were captured to generate a coaching evaluation. Try speaking clearly for at least 5 seconds.',
        );
        return;
      }

      const avgWpm = Math.round((wordCount / durationSec) * 60);
      const localFillers = detectFillersInText(finalTranscript);
      const fillersPerMin = Number(((localFillers.total / durationSec) * 60).toFixed(1));

      if (!wordTimestamps.length && wordCount > 0) {
        const step = durationSec / wordCount;
        wordTimestamps = words.map((w, idx) => ({
          word: w,
          timeSec: Number((idx * step).toFixed(1)),
        }));
      }

      const evalRes = await authFetch('/api/coaching/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          sessionType: initialPrompt?.sessionType || 'speaking_coach',
          scenario: scenarioLabel,
          category: categoryLabel,
          promptText: customPrompt,
          recommendedStructure: initialPrompt?.recommendedStructure || [],
          durationSec,
          wordCount,
          avgWpm,
          fillerCount: localFillers.total,
          fillersPerMinute: fillersPerMin,
          avgPauseSec: speechSnap?.avgPauseSec || 0,
          pitchMeanHz: speechSnap?.pitchMeanHz || 0,
          pitchVariationScore: speechSnap?.pitchVariationScore || 50,
          vocalEnergyScore: speechSnap?.vocalEnergyScore || 50,
          monotonyIndex: speechSnap?.monotonyIndex || 50,
          risingEndingsPct: speechSnap?.risingEndingsPct || 0,
          fallingEndingsPct: speechSnap?.fallingEndingsPct || 0,
          eyeContactPct: webcamEnabled ? visionSnap?.eyeContactPct || 0 : 0,
          faceVisibilityPct: webcamEnabled ? visionSnap?.faceVisibilityPct || 0 : 0,
          gazeAwayCount: webcamEnabled ? visionSnap?.gazeAwayCount || 0 : 0,
          expressionVariationScore: webcamEnabled ? visionSnap?.expressionVariationScore || 0 : 0,
          webcamEnabled,
          transcript: finalTranscript,
          wordTimestamps,
        }),
      });

      const evalData = await evalRes.json();
      if (!evalRes.ok) {
        throw new Error(evalData.error || 'Coaching evaluation failed.');
      }

      const saved = await saveCoachingSession(userId, {
        sessionType: initialPrompt?.sessionType || 'speaking_coach',
        scenario: scenarioLabel,
        category: categoryLabel,
        promptText: customPrompt,
        durationSec,
        wordCount,
        avgWpm,
        fillerCount: evalData.adjustedFillerCount ?? localFillers.total,
        fillersPerMinute: evalData.adjustedFillersPerMin ?? fillersPerMin,
        avgPauseSec: speechSnap?.avgPauseSec || 0,
        pitchMeanHz: speechSnap?.pitchMeanHz || 0,
        pitchVariationScore: speechSnap?.pitchVariationScore || 50,
        vocalEnergyScore: speechSnap?.vocalEnergyScore || 50,
        monotonyIndex: speechSnap?.monotonyIndex || 50,
        risingEndingsPct: speechSnap?.risingEndingsPct || 0,
        fallingEndingsPct: speechSnap?.fallingEndingsPct || 0,
        eyeContactPct: webcamEnabled ? visionSnap?.eyeContactPct || 0 : 0,
        faceVisibilityPct: webcamEnabled ? visionSnap?.faceVisibilityPct || 0 : 0,
        gazeAwayCount: webcamEnabled ? visionSnap?.gazeAwayCount || 0 : 0,
        expressionVariationScore: webcamEnabled ? visionSnap?.expressionVariationScore || 0 : 0,
        webcamEnabled,
        overallScore: evalData.overallScore,
        speechClarityScore: evalData.speechClarityScore,
        answerStructureScore: evalData.answerStructureScore,
        transcript: finalTranscript,
        fillerBreakdown: localFillers.breakdown,
        pacingTimeline: timelineRef.current,
        timestampedFeedback: evalData.timestampedFeedback || [],
        report: evalData.report,
      });

      // If launched as a targeted Improvement Plan exercise, log completion automatically
      if (initialPrompt?.exerciseMeta) {
        const ex = initialPrompt.exerciseMeta;
        let measured = evalData.overallScore;
        let passed = evalData.overallScore >= ex.targetValue;
        if (ex.category === 'Filler Reduction') {
          measured = saved.fillersPerMinute;
          passed = measured <= ex.targetValue;
        } else if (ex.category === 'Speaking Pace') {
          measured = saved.avgWpm;
          passed = measured >= userProfile.targetWpmMin && measured <= userProfile.targetWpmMax;
        } else if (ex.category === 'Eye Contact') {
          measured = saved.eyeContactPct;
          passed = measured >= ex.targetValue;
        } else if (ex.category === 'Voice Modulation') {
          measured = saved.pitchVariationScore;
          passed = measured >= ex.targetValue;
        }
        await saveExerciseLog(userId, {
          exerciseId: ex.id,
          exerciseTitle: ex.title,
          focusMetric: ex.focusMetric,
          measuredValue: Number(measured),
          targetValue: ex.targetValue,
          passed,
          notes: `Completed ${durationSec}s drill (${saved.avgWpm} WPM, ${saved.fillersPerMinute} fillers/min).`,
        });
      }

      setCompletedSession(saved);
      onSessionSaved(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to finalize coaching session.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  const wpmStatus =
    !liveSpeech || liveSpeech.currentWpm === 0
      ? { label: 'Listening', cls: 'text-slate-500 dark:text-slate-400' }
      : liveSpeech.currentWpm < userProfile.targetWpmMin
        ? { label: 'Too Slow', cls: 'text-amber-600 dark:text-amber-400' }
        : liveSpeech.currentWpm > userProfile.targetWpmMax
          ? { label: 'Too Fast', cls: 'text-red-600 dark:text-red-400' }
          : { label: 'Target Zone', cls: 'text-emerald-600 dark:text-emerald-400' };

  return (
    <div className="space-y-6">
      {/* Header & Active Prompt Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Real-Time Speaking Coach
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Live pace, filler detection, vocal modulation, sentence-end intonation, and camera presence analysis.
          </p>
        </div>

        {initialPrompt && onClearInitialPrompt && (
          <button
            type="button"
            onClick={onClearInitialPrompt}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Reset to Free Practice
          </button>
        )}
      </div>

      {/* Scenario & Privacy Controls */}
      {!isRecording && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          {!initialPrompt && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Speaking Context
              </div>
              <div className="flex flex-wrap gap-2">
                {SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setSelectedScenarioId(sc.id);
                      setCustomPrompt(sc.defaultPrompt);
                    }}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      selectedScenarioId === sc.id
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                {activeScenario.guidance}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="coach-prompt"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Practice Topic / Prompt ({scenarioLabel})
            </label>
            <textarea
              id="coach-prompt"
              rows={2}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {initialPrompt?.recommendedStructure && initialPrompt.recommendedStructure.length > 0 && (
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Recommended Answer Structure
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {initialPrompt.recommendedStructure.map((step, idx) => (
                  <li key={idx}>• {step}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const next = !webcamEnabled;
                  setWebcamEnabled(next);
                  if (!next && previewActive) {
                    cleanupStreams();
                  }
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {webcamEnabled ? (
                  <>
                    <Camera className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    <span>Webcam Eye-Contact Analysis: On</span>
                  </>
                ) : (
                  <>
                    <CameraOff className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    <span>Audio-Only Mode (Webcam Off)</span>
                  </>
                )}
              </button>

              {webcamEnabled && (
                <button
                  type="button"
                  onClick={handleTogglePreview}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <span>{previewActive ? 'Stop Camera Preview' : 'Test Camera Preview'}</span>
                </button>
              )}

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>
                  I consent to real-time microphone{webcamEnabled ? ' and webcam' : ''} processing (no raw video is stored).
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={handleStartSession}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>{isAnalyzing ? 'Analyzing Session...' : 'Start Practice Session'}</span>
            </button>
          </div>

          {webcamEnabled && previewActive && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5 relative aspect-[4/3] rounded-lg overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover -scale-x-100"
                />
                <canvas
                  ref={overlayRef}
                  className="absolute inset-0 w-full h-full pointer-events-none -scale-x-100"
                />
              </div>
              <div className="md:col-span-7 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="font-semibold text-slate-900 dark:text-white text-sm">
                  Camera Framing Check
                </div>
                <p>{liveVision?.behavioralCue || 'Initializing camera frame analysis...'}</p>
                <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Eye Alignment: {liveVision?.gazeDirectionLabel || 'Calibrating'} · Eye Contact: {liveVision?.eyeContactPct ?? 0}%
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-sm"
        >
          {errorMsg}
        </div>
      )}

      {warningMsg && (
        <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 text-xs">
          {warningMsg}
        </div>
      )}

      {/* Active Live Studio */}
      {(isRecording || isAnalyzing) && (
        <div className="space-y-6">
          {/* Active Prompt & Stop Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                {isAnalyzing ? 'Generating Evaluation Report...' : `Live Recording · ${scenarioLabel}`}
              </div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                {customPrompt}
              </div>
            </div>

            <button
              type="button"
              onClick={handleStopSession}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              <span>{isAnalyzing ? 'Evaluating...' : 'Finish & Analyze'}</span>
            </button>
          </div>

          {/* Live Metrics Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Live Pace (WPM)</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {liveSpeech?.currentWpm ?? 0}
              </div>
              <div className={`text-xs font-medium mt-1 ${wpmStatus.cls}`}>{wpmStatus.label}</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Filler Words</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {liveSpeech?.fillerCount ?? 0}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                {liveSpeech?.fillersPerMinute ?? 0}/min
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Vocal Pitch & Endings</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {liveSpeech?.pitchHz ? `${liveSpeech.pitchHz} Hz` : '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Last contour: {liveSpeech?.lastIntonationLabel || 'Calibrating'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Eye Contact</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {webcamEnabled ? `${liveVision?.eyeContactPct ?? 0}%` : 'Off'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {webcamEnabled ? liveVision?.gazeDirectionLabel || 'Initializing' : 'Audio-only mode'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Elapsed Time</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {Math.floor((liveSpeech?.elapsedSec ?? 0) / 60)}:
                {Math.floor((liveSpeech?.elapsedSec ?? 0) % 60)
                  .toString()
                  .padStart(2, '0')}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                {liveSpeech?.wordCount ?? 0} words
              </div>
            </div>
          </div>

          {/* Webcam + Live Transcript Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {webcamEnabled && (
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Camera Presence Monitor</span>
                  <span>
                    {liveVision?.engineMode === 'mediapipe'
                      ? 'FaceLandmarker Active'
                      : 'Frame Geometry Active'}
                  </span>
                </div>
                <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-slate-950">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover -scale-x-100"
                  />
                  <canvas
                    ref={overlayRef}
                    className="absolute inset-0 w-full h-full pointer-events-none -scale-x-100"
                  />
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                  <span>{liveVision?.behavioralCue || 'Calibrating camera frame...'}</span>
                  <span className="font-mono tabular-nums shrink-0">
                    Away: {liveVision?.gazeAwayCount ?? 0}
                  </span>
                </div>
              </div>
            )}

            <div
              className={`${
                webcamEnabled ? 'lg:col-span-7' : 'lg:col-span-12'
              } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Live Transcription</span>
                  <span>Vocal Energy: {liveSpeech?.vocalEnergyScore ?? 0}/100</span>
                </div>
                <div className="min-h-[190px] max-h-64 overflow-y-auto p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {liveSpeech?.liveTranscript || liveSpeech?.interimTranscript ? (
                    <>
                      <span>{liveSpeech.liveTranscript} </span>
                      <span className="text-slate-400 dark:text-slate-500">
                        {liveSpeech.interimTranscript}
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">
                      Start speaking naturally. Live transcription appears here in real time; if your browser suppresses SpeechRecognition, audio is still recorded for post-session transcription.
                    </span>
                  )}
                </div>
              </div>

              {/* Optional manual note fallback if microphone speech API is blocked */}
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Live Filler Habit Counter
                </label>
                <div className="flex flex-wrap gap-3 text-xs font-mono text-slate-700 dark:text-slate-300">
                  {Object.keys(liveSpeech?.fillerBreakdown || {}).length > 0 ? (
                    Object.entries(liveSpeech!.fillerBreakdown).map(([w, count]) => (
                      <span key={w}>
                        {w}: {count}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 font-sans">No filler words flagged yet.</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Completed Session Evaluation Report */}
      {completedSession && !isRecording && (
        <SessionReportView
          session={completedSession}
          onClose={() => setCompletedSession(null)}
        />
      )}
    </div>
  );
};
