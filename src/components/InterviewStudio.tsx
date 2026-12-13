import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  FileText,
  Mic,
  Send,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  SpeechAudioSession,
  detectFillersInText,
  type LiveSpeechSnapshot,
} from '../engines/speechAudioEngine';
import { VisionCoachEngine, type LiveVisionMetrics } from '../engines/visionEngine';
import {
  deleteResumeProfile,
  saveCoachingSession,
  saveResumeProfile,
} from '../services/firestoreService';
import type {
  CoachingSession,
  InterviewTurn,
  PacingPoint,
  ResumeProfile,
  UserProfile,
  WordTimestamp,
} from '../types';
import { SessionReportView } from './SessionReportView';

interface InterviewStudioProps {
  userId: string;
  userProfile: UserProfile;
  resumes: ResumeProfile[];
  onResumesChange: () => void;
  onSessionSaved: (session: CoachingSession) => void;
}

const INTERVIEW_CATEGORIES = [
  'HR Interview',
  'Technical Interview',
  'Behavioral Interview',
  'Project-Based Interview',
  'Communication & General Aptitude',
] as const;

export const InterviewStudio: React.FC<InterviewStudioProps> = ({
  userId,
  userProfile,
  resumes,
  onResumesChange,
  onSessionSaved,
}) => {
  const [selectedResumeId, setSelectedResumeId] = useState<string>(resumes[0]?.id || '');
  const [category, setCategory] = useState<string>(INTERVIEW_CATEGORIES[0]);
  const [targetRole, setTargetRole] = useState<string>(userProfile.targetRole || 'Software Engineer');
  const [jobDescription, setJobDescription] = useState<string>('');
  const [totalQuestions, setTotalQuestions] = useState<number>(4);
  const [webcamEnabled, setWebcamEnabled] = useState<boolean>(userProfile.enableWebcamAnalysis);
  const [consentGiven, setConsentGiven] = useState<boolean>(false);

  const [uploadingResume, setUploadingResume] = useState<boolean>(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const [interviewActive, setInterviewActive] = useState<boolean>(false);
  const [loadingQuestion, setLoadingQuestion] = useState<boolean>(false);
  const [evaluatingFinal, setEvaluatingFinal] = useState<boolean>(false);
  const [speakingAudio, setSpeakingAudio] = useState<boolean>(false);
  const [avatarFailed, setAvatarFailed] = useState<boolean>(false);
  const [interviewError, setInterviewError] = useState<string | null>(null);

  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<{
    question: string;
    acknowledgment: string;
    difficulty: string;
    focusTopic: string;
    isFollowUp: boolean;
  } | null>(null);
  const [questionIndex, setQuestionIndex] = useState<number>(1);
  const [isRecordingAnswer, setIsRecordingAnswer] = useState<boolean>(false);
  const [liveSpeech, setLiveSpeech] = useState<LiveSpeechSnapshot | null>(null);
  const [liveVision, setLiveVision] = useState<LiveVisionMetrics | null>(null);
  const [completedReport, setCompletedReport] = useState<CoachingSession | null>(null);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);

  // Aggregated interview telemetry across turns
  const aggregatedRef = useRef<{
    totalDurationSec: number;
    transcripts: string[];
    wordTimestamps: WordTimestamp[];
    timeline: PacingPoint[];
    pitchMeans: number[];
    pitchVars: number[];
    energies: number[];
    monotonies: number[];
    risingPcts: number[];
    fallingPcts: number[];
    pauses: number[];
    eyeContactPcts: number[];
    faceVisPcts: number[];
    gazeAways: number;
    exprVars: number[];
  }>({
    totalDurationSec: 0,
    transcripts: [],
    wordTimestamps: [],
    timeline: [],
    pitchMeans: [],
    pitchVars: [],
    energies: [],
    monotonies: [],
    risingPcts: [],
    fallingPcts: [],
    pauses: [],
    eyeContactPcts: [],
    faceVisPcts: [],
    gazeAways: 0,
    exprVars: [],
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const speechRef = useRef<SpeechAudioSession | null>(null);
  const visionRef = useRef<VisionCoachEngine | null>(null);
  const latestVisionRef = useRef<LiveVisionMetrics | null>(null);
  const latestSpeechRef = useRef<LiveSpeechSnapshot | null>(null);
  const turnTimelineRef = useRef<PacingPoint[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  useEffect(() => {
    return () => {
      stopMedia();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const videoEl = videoRef.current;
    if (!activeStream || !webcamEnabled || !isRecordingAnswer || !videoEl) {
      return;
    }

    videoEl.srcObject = activeStream;
    void videoEl.play().catch(() => undefined);

    const startVision = async () => {
      const vision = new VisionCoachEngine();
      visionRef.current = vision;
      await vision.init();
      if (cancelled || !videoRef.current) return;
      vision.start(videoRef.current, overlayRef.current, (m) => {
        latestVisionRef.current = m;
        setLiveVision(m);
      });
    };

    void startVision();

    return () => {
      cancelled = true;
      visionRef.current?.stop();
    };
  }, [activeStream, webcamEnabled, isRecordingAnswer]);

  function stopMedia() {
    visionRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActiveStream(null);
  }

  const activeResume = resumes.find((r) => r.id === selectedResumeId) || null;

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingResume(true);
    setResumeError(null);

    try {
      const form = new FormData();
      form.append('file', file);
      const res = await authFetch('/api/resume/parse', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to parse resume.');
      }

      const saved = await saveResumeProfile(userId, data);
      setSelectedResumeId(saved.id);
      if (saved.targetRole) {
        setTargetRole(saved.targetRole);
      }
      onResumesChange();
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Resume upload failed.');
    } finally {
      setUploadingResume(false);
      e.target.value = '';
    }
  }

  async function handleDeleteResume(id: string) {
    await deleteResumeProfile(userId, id);
    if (selectedResumeId === id) setSelectedResumeId('');
    onResumesChange();
  }

  async function playQuestionVoice(text: string) {
    try {
      setSpeakingAudio(true);
      const res = await authFetch('/api/tts/speak', {
        method: 'POST',
        body: JSON.stringify({
          text,
          voiceName: 'Kore',
          style: 'Clear, attentive, conversational job interviewer',
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.audioBase64) {
        if (audioPlayerRef.current) {
          audioPlayerRef.current.pause();
        }
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        audioPlayerRef.current = audio;
        audio.onended = () => setSpeakingAudio(false);
        audio.onerror = () => setSpeakingAudio(false);
        await audio.play().catch(() => setSpeakingAudio(false));
      } else {
        setSpeakingAudio(false);
      }
    } catch {
      setSpeakingAudio(false);
    }
  }

  async function startInterview() {
    setInterviewError(null);
    setCompletedReport(null);

    if (!consentGiven) {
      setInterviewError('Please confirm microphone (and optional camera) consent to begin the verbal interview.');
      return;
    }

    aggregatedRef.current = {
      totalDurationSec: 0,
      transcripts: [],
      wordTimestamps: [],
      timeline: [],
      pitchMeans: [],
      pitchVars: [],
      energies: [],
      monotonies: [],
      risingPcts: [],
      fallingPcts: [],
      pauses: [],
      eyeContactPcts: [],
      faceVisPcts: [],
      gazeAways: 0,
      exprVars: [],
    };

    setTurns([]);
    setQuestionIndex(1);
    setInterviewActive(true);
    setLoadingQuestion(true);

    try {
      const res = await authFetch('/api/interview/next', {
        method: 'POST',
        body: JSON.stringify({
          category,
          targetRole,
          jobDescription,
          resumeProfile: activeResume,
          turns: [],
          questionIndex: 1,
          totalQuestions,
        }),
      });
      const qData = await res.json();
      if (!res.ok) throw new Error(qData.error || 'Could not start AI interview.');

      setCurrentQuestion(qData);
      setTurns([{ role: 'interviewer', text: qData.question, difficulty: qData.difficulty }]);
      setLoadingQuestion(false);
      void playQuestionVoice(qData.question);
    } catch (err) {
      setInterviewActive(false);
      setLoadingQuestion(false);
      setInterviewError(err instanceof Error ? err.message : 'Failed to start interview.');
    }
  }

  async function startAnswerRecording() {
    setInterviewError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: webcamEnabled
          ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
          : false,
      });
      streamRef.current = stream;
      setActiveStream(stream);
      setIsRecordingAnswer(true);

      const speech = new SpeechAudioSession();
      speechRef.current = speech;
      speech.start(stream, (snap, timeline) => {
        latestSpeechRef.current = snap;
        setLiveSpeech(snap);
        turnTimelineRef.current = [...timeline];
      });
    } catch (err) {
      stopMedia();
      setIsRecordingAnswer(false);
      setInterviewError(
        err instanceof Error ? `Device permission error: ${err.message}` : 'Microphone/camera access failed.',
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

  async function submitAnswerAndAdvance() {
    if (!speechRef.current) return;
    setIsRecordingAnswer(false);
    setLoadingQuestion(true);
    setInterviewError(null);

    try {
      const speechSnap = latestSpeechRef.current;
      const visionSnap = latestVisionRef.current;
      const stopped = await speechRef.current.stop();
      stopMedia();

      let answerText = stopped.transcript.trim();
      if (answerText.split(/\s+/).filter(Boolean).length < 3 && stopped.audioBlob) {
        const b64 = await blobToBase64(stopped.audioBlob);
        const transRes = await authFetch('/api/audio/transcribe', {
          method: 'POST',
          body: JSON.stringify({
            audioBase64: b64,
            mimeType: stopped.audioBlob.type || 'audio/webm',
          }),
        });
        if (transRes.ok) {
          const tj = await transRes.json();
          if (tj.transcript) answerText = tj.transcript;
        }
      }

      if (!answerText) {
        setLoadingQuestion(false);
        setInterviewError('No speech detected for this answer. Please try recording your answer again.');
        return;
      }

      // Accumulate turn telemetry
      const agg = aggregatedRef.current;
      const turnDuration = Math.max(1, Math.round(speechSnap?.elapsedSec || 5));
      const baseOffset = agg.totalDurationSec;
      agg.totalDurationSec += turnDuration;
      agg.transcripts.push(answerText);
      stopped.wordTimestamps.forEach((wt) => {
        if (agg.wordTimestamps.length < 120) {
          agg.wordTimestamps.push({ ...wt, timeSec: Number((wt.timeSec + baseOffset).toFixed(1)) });
        }
      });
      turnTimelineRef.current.forEach((pt) => {
        if (agg.timeline.length < 115) {
          agg.timeline.push({
            ...pt,
            sec: pt.sec + baseOffset,
            eyeContact: visionSnap?.eyeContactPct ?? 100,
          });
        }
      });
      if (speechSnap?.pitchMeanHz) agg.pitchMeans.push(speechSnap.pitchMeanHz);
      if (speechSnap) {
        agg.pitchVars.push(speechSnap.pitchVariationScore);
        agg.energies.push(speechSnap.vocalEnergyScore);
        agg.monotonies.push(speechSnap.monotonyIndex);
        agg.risingPcts.push(speechSnap.risingEndingsPct);
        agg.fallingPcts.push(speechSnap.fallingEndingsPct);
        if (speechSnap.avgPauseSec > 0) agg.pauses.push(speechSnap.avgPauseSec);
      }
      if (webcamEnabled && visionSnap) {
        agg.eyeContactPcts.push(visionSnap.eyeContactPct);
        agg.faceVisPcts.push(visionSnap.faceVisibilityPct);
        agg.gazeAways += visionSnap.gazeAwayCount;
        agg.exprVars.push(visionSnap.expressionVariationScore);
      }

      const updatedTurns: InterviewTurn[] = [
        ...turns,
        { role: 'candidate', text: answerText, timeSec: baseOffset + turnDuration },
      ];
      setTurns(updatedTurns);

      const nextIndex = questionIndex + 1;
      if (nextIndex > totalQuestions) {
        // Finalize entire interview evaluation
        await finalizeInterview(updatedTurns);
        return;
      }

      const res = await authFetch('/api/interview/next', {
        method: 'POST',
        body: JSON.stringify({
          category,
          targetRole,
          jobDescription,
          resumeProfile: activeResume,
          turns: updatedTurns,
          questionIndex: nextIndex,
          totalQuestions,
        }),
      });
      const qData = await res.json();
      if (!res.ok) throw new Error(qData.error || 'Failed to get next question.');

      const turnsWithFeedback = updatedTurns.map((t, idx) =>
        idx === updatedTurns.length - 1 ? { ...t, quickFeedback: qData.turnFeedback } : t,
      );

      if (qData.isComplete) {
        await finalizeInterview(turnsWithFeedback);
        return;
      }

      const fullPrompt = qData.acknowledgment
        ? `${qData.acknowledgment} ${qData.question}`
        : qData.question;

      setQuestionIndex(nextIndex);
      setCurrentQuestion(qData);
      setTurns([
        ...turnsWithFeedback,
        { role: 'interviewer', text: qData.question, difficulty: qData.difficulty },
      ]);
      setLoadingQuestion(false);
      void playQuestionVoice(fullPrompt);
    } catch (err) {
      setLoadingQuestion(false);
      setInterviewError(err instanceof Error ? err.message : 'Failed to process interview turn.');
    }
  }

  async function finalizeInterview(finalTurns: InterviewTurn[]) {
    setEvaluatingFinal(true);
    setLoadingQuestion(false);

    try {
      const agg = aggregatedRef.current;
      const combinedTranscript = agg.transcripts.join(' ').trim();
      const words = combinedTranscript.split(/\s+/).filter(Boolean);
      const wordCount = words.length;
      const durationSec = Math.max(1, agg.totalDurationSec);
      const avgWpm = Math.round((wordCount / durationSec) * 60);
      const fillers = detectFillersInText(combinedTranscript);
      const fillersPerMin = Number(((fillers.total / durationSec) * 60).toFixed(1));

      const avg = (arr: number[], fallback = 0) =>
        arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : fallback;

      const avgPauseSec = agg.pauses.length
        ? Number((agg.pauses.reduce((a, b) => a + b, 0) / agg.pauses.length).toFixed(2))
        : 0;

      const conversationSummary = finalTurns
        .map((t) => `${t.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${t.text}`)
        .join('\n');

      const evalRes = await authFetch('/api/coaching/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          sessionType: 'interview',
          scenario: `${category} — ${targetRole}`,
          category,
          promptText: finalTurns
            .filter((t) => t.role === 'interviewer')
            .map((t) => t.text)
            .join(' | '),
          durationSec,
          wordCount,
          avgWpm,
          fillerCount: fillers.total,
          fillersPerMinute: fillersPerMin,
          avgPauseSec,
          pitchMeanHz: avg(agg.pitchMeans, 0),
          pitchVariationScore: avg(agg.pitchVars, 55),
          vocalEnergyScore: avg(agg.energies, 55),
          monotonyIndex: avg(agg.monotonies, 45),
          risingEndingsPct: avg(agg.risingPcts, 25),
          fallingEndingsPct: avg(agg.fallingPcts, 60),
          eyeContactPct: webcamEnabled ? avg(agg.eyeContactPcts, 0) : 0,
          faceVisibilityPct: webcamEnabled ? avg(agg.faceVisPcts, 0) : 0,
          gazeAwayCount: webcamEnabled ? agg.gazeAways : 0,
          expressionVariationScore: webcamEnabled ? avg(agg.exprVars, 50) : 0,
          webcamEnabled,
          transcript: combinedTranscript,
          wordTimestamps: agg.wordTimestamps,
        }),
      });

      const evalData = await evalRes.json();
      if (!evalRes.ok) throw new Error(evalData.error || 'Failed to evaluate interview.');

      const saved = await saveCoachingSession(userId, {
        sessionType: 'interview',
        scenario: `${category} — ${targetRole}`,
        category,
        promptText: conversationSummary.slice(0, 1950),
        durationSec,
        wordCount,
        avgWpm,
        fillerCount: evalData.adjustedFillerCount ?? fillers.total,
        fillersPerMinute: evalData.adjustedFillersPerMin ?? fillersPerMin,
        avgPauseSec,
        pitchMeanHz: avg(agg.pitchMeans, 0),
        pitchVariationScore: avg(agg.pitchVars, 55),
        vocalEnergyScore: avg(agg.energies, 55),
        monotonyIndex: avg(agg.monotonies, 45),
        risingEndingsPct: avg(agg.risingPcts, 25),
        fallingEndingsPct: avg(agg.fallingPcts, 60),
        eyeContactPct: webcamEnabled ? avg(agg.eyeContactPcts, 0) : 0,
        faceVisibilityPct: webcamEnabled ? avg(agg.faceVisPcts, 0) : 0,
        gazeAwayCount: webcamEnabled ? agg.gazeAways : 0,
        expressionVariationScore: webcamEnabled ? avg(agg.exprVars, 50) : 0,
        webcamEnabled,
        overallScore: evalData.overallScore,
        speechClarityScore: evalData.speechClarityScore,
        answerStructureScore: evalData.answerStructureScore,
        transcript: combinedTranscript,
        fillerBreakdown: fillers.breakdown,
        pacingTimeline: agg.timeline,
        timestampedFeedback: evalData.timestampedFeedback || [],
        report: evalData.report,
      });

      setInterviewActive(false);
      setCompletedReport(saved);
      onSessionSaved(saved);
    } catch (err) {
      setInterviewError(err instanceof Error ? err.message : 'Failed to generate interview report.');
    } finally {
      setEvaluatingFinal(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          AI Interview Preparation
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Upload your resume, configure the interview track, and practice adaptive verbal interviews with full delivery evaluation.
        </p>
      </div>

      {!interviewActive && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Resume Upload & Structured Candidate Profile */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Resume Context
              </h2>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer transition-colors whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{uploadingResume ? 'Parsing...' : 'Upload PDF / DOCX'}</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={handleResumeUpload}
                  disabled={uploadingResume}
                  className="sr-only"
                />
              </label>
            </div>

            {resumeError && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-xs">
                {resumeError}
              </div>
            )}

            {resumes.length === 0 ? (
              <div className="p-6 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                <FileText className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No resume uploaded yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload a PDF or DOCX resume to unlock personalized questions grounded in your projects, skills, and internships.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                    Saved Candidate Profiles
                  </label>
                  <div className="space-y-2">
                    {resumes.map((r) => (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between gap-2 p-3 rounded-lg border text-sm ${
                          selectedResumeId === r.id
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedResumeId(r.id)}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="font-medium text-slate-900 dark:text-white truncate">
                            {r.candidateName} — {r.targetRole}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {r.fileName} · {r.skills.length} skills · {r.projects.length} projects
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteResume(r.id)}
                          aria-label="Delete resume"
                          className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {activeResume && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      Extracted Profile Summary
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {activeResume.summary}
                    </p>
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Skills: </span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {activeResume.skills.slice(0, 14).join(', ')}
                      </span>
                    </div>
                    {activeResume.projects.length > 0 && (
                      <div>
                        <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Key Projects
                        </div>
                        <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                          {activeResume.projects.slice(0, 3).map((p, idx) => (
                            <li key={idx}>
                              • {p.name} ({p.role})
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interview Configuration */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Configure Interview Session
            </h2>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Interview Category
              </label>
              <div className="flex flex-wrap gap-2">
                {INTERVIEW_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      category === cat
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="interview-role"
                  className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
                >
                  Target Job Role
                </label>
                <input
                  id="interview-role"
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="interview-count"
                  className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
                >
                  Questions Count
                </label>
                <select
                  id="interview-count"
                  value={totalQuestions}
                  onChange={(e) => setTotalQuestions(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value={3}>3 Questions (Quick Screening)</option>
                  <option value={4}>4 Questions (Standard Round)</option>
                  <option value={6}>6 Questions (Full Loop)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="interview-jd"
                className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
              >
                Job Description (Optional)
              </label>
              <textarea
                id="interview-jd"
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste key responsibilities or requirements from the job posting to tailor interviewer probes..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setWebcamEnabled((v) => !v)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                >
                  {webcamEnabled ? (
                    <>
                      <Camera className="w-3.5 h-3.5 text-blue-600" />
                      <span>Webcam Eye-Contact Tracking: On</span>
                    </>
                  ) : (
                    <>
                      <CameraOff className="w-3.5 h-3.5 text-slate-400" />
                      <span>Audio-Only Interview</span>
                    </>
                  )}
                </button>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span>I consent to live voice & camera analysis during this mock interview.</span>
                </label>
              </div>

              <button
                type="button"
                onClick={startInterview}
                disabled={loadingQuestion}
                className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {loadingQuestion ? 'Preparing Interview...' : 'Start Interview'}
              </button>
            </div>
          </div>
        </div>
      )}

      {interviewError && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-sm"
        >
          {interviewError}
        </div>
      )}

      {/* Active Interactive Interview Stage */}
      {interviewActive && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            {/* Interviewer Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-200 dark:bg-slate-800 shrink-0">
                  {!avatarFailed ? (
                    <img
                      src="/src/assets/images/coach_portrait_avatar_1797166212808.jpg"
                      alt="AI Interviewer portrait"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-slate-600">
                      AI
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {category} · Question {questionIndex} of {totalQuestions} ·{' '}
                    {currentQuestion?.difficulty || 'Calibrating'}
                    {currentQuestion?.isFollowUp ? ' · Adaptive Follow-Up' : ''}
                  </div>
                  <div className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {targetRole} Panel
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {currentQuestion && (
                  <button
                    type="button"
                    onClick={() => playQuestionVoice(currentQuestion.question)}
                    disabled={speakingAudio}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Volume2 className="w-4 h-4 text-blue-600" />
                    <span>{speakingAudio ? 'Speaking...' : 'Play Question Audio'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    stopMedia();
                    setIsRecordingAnswer(false);
                    setInterviewActive(false);
                  }}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  End Early
                </button>
              </div>
            </div>

            {/* Question & Conversation History */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-2">
                  <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {currentQuestion?.focusTopic || 'Current Question'}
                  </div>
                  <p className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                    {loadingQuestion
                      ? 'Formulating next question...'
                      : evaluatingFinal
                        ? 'Compiling full interview evaluation report...'
                        : currentQuestion?.question}
                  </p>
                </div>

                {/* Live Recording Controls */}
                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  {!isRecordingAnswer ? (
                    <button
                      type="button"
                      onClick={startAnswerRecording}
                      disabled={loadingQuestion || evaluatingFinal}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Answer Verbally</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={submitAnswerAndAdvance}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Send className="w-4 h-4" />
                      <span>
                        {questionIndex >= totalQuestions
                          ? 'Submit Final Answer & Evaluate'
                          : 'Submit Answer & Continue'}
                      </span>
                    </button>
                  )}

                  {isRecordingAnswer && (
                    <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <span>{liveSpeech?.currentWpm ?? 0} WPM</span>
                      <span>Fillers: {liveSpeech?.fillerCount ?? 0}</span>
                      {webcamEnabled && <span>Eye: {liveVision?.eyeContactPct ?? 0}%</span>}
                    </div>
                  )}
                </div>

                {isRecordingAnswer && (
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-sm text-slate-700 dark:text-slate-300 min-h-[110px]">
                    {liveSpeech?.liveTranscript || liveSpeech?.interimTranscript ? (
                      <>
                        <span>{liveSpeech.liveTranscript} </span>
                        <span className="text-slate-400">{liveSpeech.interimTranscript}</span>
                      </>
                    ) : (
                      <span className="text-slate-400">Listening to your response...</span>
                    )}
                  </div>
                )}

                {/* Prior Turns */}
                {turns.length > 1 && (
                  <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Session Transcript Log
                    </div>
                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {turns.map((t, idx) => (
                        <div key={idx} className="text-xs space-y-1">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {t.role === 'interviewer' ? 'Interviewer: ' : 'You: '}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300">{t.text}</span>
                          {t.quickFeedback && (
                            <div className="text-blue-600 dark:text-blue-400 pl-3">
                              Coach note: {t.quickFeedback}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Camera Monitor during Interview */}
              <div className="lg:col-span-5">
                {webcamEnabled ? (
                  <div className="space-y-2">
                    <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800">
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
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {isRecordingAnswer
                        ? liveVision?.behavioralCue || 'Analyzing camera alignment...'
                        : 'Camera activates when you click Answer Verbally.'}
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-[220px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex flex-col items-center justify-center p-6 text-center space-y-2">
                    <CameraOff className="w-6 h-6 text-slate-400" />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Audio-only interview mode is active. Scoring weights automatically adjust to vocal and content metrics.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Completed Interview Report */}
      {completedReport && !interviewActive && (
        <SessionReportView
          session={completedReport}
          onClose={() => setCompletedReport(null)}
        />
      )}
    </div>
  );
};
