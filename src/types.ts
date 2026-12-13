export type ExperienceLevel = 'Student' | 'Early Career' | 'Mid-Level' | 'Senior' | 'Executive';
export type ThemeMode = 'light' | 'dark';
export type SessionType = 'speaking_coach' | 'interview' | 'faq_practice' | 'exercise';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  targetWpmMin: number;
  targetWpmMax: number;
  enableWebcamAnalysis: boolean;
  saveTranscriptsOnly: boolean;
  theme: ThemeMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResumeProject {
  name: string;
  role: string;
  technologies: string[];
  impact: string;
}

export interface ResumeExperience {
  title: string;
  company: string;
  duration: string;
  highlights: string[];
}

export interface ResumeEducation {
  degree: string;
  institution: string;
  year: string;
}

export interface ResumeProfile {
  id: string;
  userId: string;
  fileName: string;
  candidateName: string;
  targetRole: string;
  summary: string;
  skills: string[];
  projects: ResumeProject[];
  experience: ResumeExperience[];
  education: ResumeEducation[];
  rawTextExcerpt: string;
  createdAt?: unknown;
}

export interface PacingPoint {
  sec: number;
  wpm: number;
  pitchHz: number;
  energy: number;
  eyeContact: number;
}

export interface TimestampedFeedbackItem {
  timeSec: number;
  type: 'pace' | 'filler' | 'intonation' | 'eye_contact' | 'clarity' | 'strength';
  quote: string;
  note: string;
}

export interface ScoringWeights {
  pace: number;
  fillers: number;
  modulation: number;
  clarityGrammar: number;
  eyeContact: number;
  facialPresentation: number;
  structureRelevance: number;
}

export interface SessionEvaluationReport {
  strongestAspects: string[];
  weakestAspects: string[];
  suggestions: string[];
  recommendedExercises: string[];
  improvedAnswerExample: string;
  intonationAnalysis: string;
  contextualFillerNotes: string;
  subScores: {
    pace: number;
    fillers: number;
    modulation: number;
    clarityGrammar: number;
    eyeContact: number;
    facialPresentation: number;
    structureRelevance: number;
  };
  scoringWeights: ScoringWeights;
}

export interface CoachingSession {
  id: string;
  userId: string;
  sessionType: SessionType;
  scenario: string;
  category: string;
  promptText: string;
  durationSec: number;
  wordCount: number;
  avgWpm: number;
  fillerCount: number;
  fillersPerMinute: number;
  avgPauseSec: number;
  pitchMeanHz: number;
  pitchVariationScore: number;
  vocalEnergyScore: number;
  monotonyIndex: number;
  risingEndingsPct: number;
  fallingEndingsPct: number;
  eyeContactPct: number;
  faceVisibilityPct: number;
  gazeAwayCount: number;
  expressionVariationScore: number;
  webcamEnabled: boolean;
  overallScore: number;
  speechClarityScore: number;
  answerStructureScore: number;
  transcript: string;
  fillerBreakdown: Record<string, number>;
  pacingTimeline: PacingPoint[];
  timestampedFeedback: TimestampedFeedbackItem[];
  report: SessionEvaluationReport;
  createdAt?: unknown;
}

export interface ImprovementFocusArea {
  area: string;
  currentMetric: string;
  targetMetric: string;
  rationale: string;
}

export interface PlanExercise {
  id: string;
  title: string;
  category: 'Speaking Pace' | 'Filler Reduction' | 'Voice Modulation' | 'Eye Contact' | 'Reading Aloud' | 'Interview Structure';
  focusMetric: string;
  currentBaseline: number;
  targetValue: number;
  unit: string;
  durationMinutes: number;
  instructions: string;
  promptTopic: string;
}

export interface ImprovementPlan {
  id: string;
  userId: string;
  focusAreas: ImprovementFocusArea[];
  weeklyGoalSummary: string;
  exercises: PlanExercise[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExerciseCompletion {
  id: string;
  userId: string;
  exerciseId: string;
  exerciseTitle: string;
  focusMetric: string;
  measuredValue: number;
  targetValue: number;
  passed: boolean;
  notes: string;
  createdAt?: unknown;
}

export interface WordTimestamp {
  word: string;
  timeSec: number;
  isFillerCandidate?: boolean;
}

export interface InterviewTurn {
  role: 'interviewer' | 'candidate';
  text: string;
  timeSec?: number;
  difficulty?: string;
  quickFeedback?: string;
}

export interface FaqQuestion {
  id: string;
  category: string;
  question: string;
  purpose: string;
  interviewerExpects: string;
  recommendedStructure: string[];
  exampleAnswer: string;
}
