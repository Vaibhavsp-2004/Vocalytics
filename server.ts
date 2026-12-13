import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import multer from 'multer';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import { GoogleGenAI, Type } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

// Serve MediaPipe WASM locally to prevent external CDN blocking
app.use(
  '/mediapipe-wasm',
  express.static(path.resolve(__dirname, 'node_modules/@mediapipe/tasks-vision/wasm')),
);

// Shared Gemini AI clients (module-scope)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

function ensureGeminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets.';
  }
  return null;
}

function clamp(val: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function computeTransparentScores(params: {
  sessionType: string;
  scenario: string;
  avgWpm: number;
  fillersPerMinute: number;
  pitchVariationScore: number;
  vocalEnergyScore: number;
  monotonyIndex: number;
  eyeContactPct: number;
  faceVisibilityPct: number;
  expressionVariationScore: number;
  webcamEnabled: boolean;
  clarityGrammarScore: number;
  structureRelevanceScore: number;
}) {
  const isPresentation =
    params.scenario.toLowerCase().includes('presentation') ||
    params.scenario.toLowerCase().includes('pitch');

  // Target WPM varies slightly by context
  const idealMin = isPresentation ? 115 : 105;
  const idealMax = isPresentation ? 145 : 150;
  let paceScore = 100;
  if (params.avgWpm === 0) {
    paceScore = 0;
  } else if (params.avgWpm < idealMin) {
    paceScore = clamp(100 - (idealMin - params.avgWpm) * 1.4);
  } else if (params.avgWpm > idealMax) {
    paceScore = clamp(100 - (params.avgWpm - idealMax) * 1.3);
  }

  // Filler Words score: 0-2/min -> 95-100; 5/min -> 75; 10/min -> 45; >=16/min -> 15
  const fillerScore =
    params.avgWpm === 0
      ? 0
      : clamp(100 - params.fillersPerMinute * 5.2);

  // Modulation combines pitch variation, vocal energy, and anti-monotony
  const modulationScore =
    params.avgWpm === 0
      ? 0
      : clamp(
          params.pitchVariationScore * 0.45 +
            params.vocalEnergyScore * 0.35 +
            (100 - params.monotonyIndex) * 0.2,
        );

  const eyeScore = params.webcamEnabled ? clamp(params.eyeContactPct) : 0;
  const facialScore = params.webcamEnabled
    ? clamp(params.faceVisibilityPct * 0.55 + params.expressionVariationScore * 0.45)
    : 0;

  // Configurable weights by session type & webcam state
  let weights = {
    pace: 15,
    fillers: 15,
    modulation: 20,
    clarityGrammar: 15,
    eyeContact: 15,
    facialPresentation: 5,
    structureRelevance: 15,
  };

  if (!params.webcamEnabled) {
    weights = {
      pace: 18,
      fillers: 18,
      modulation: 24,
      clarityGrammar: 20,
      eyeContact: 0,
      facialPresentation: 0,
      structureRelevance: 20,
    };
  } else if (isPresentation) {
    weights = {
      pace: 15,
      fillers: 12,
      modulation: 18,
      clarityGrammar: 13,
      eyeContact: 20,
      facialPresentation: 10,
      structureRelevance: 12,
    };
  }

  const weightedSum =
    paceScore * weights.pace +
    fillerScore * weights.fillers +
    modulationScore * weights.modulation +
    params.clarityGrammarScore * weights.clarityGrammar +
    eyeScore * weights.eyeContact +
    facialScore * weights.facialPresentation +
    params.structureRelevanceScore * weights.structureRelevance;

  const overallScore = clamp(weightedSum / 100);

  return {
    overallScore,
    subScores: {
      pace: paceScore,
      fillers: fillerScore,
      modulation: modulationScore,
      clarityGrammar: clamp(params.clarityGrammarScore),
      eyeContact: eyeScore,
      facialPresentation: facialScore,
      structureRelevance: clamp(params.structureRelevanceScore),
    },
    scoringWeights: weights,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Resume Upload & AI Extraction (PDF, DOCX, TXT)
app.post('/api/resume/parse', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
  try {
    const keyErr = ensureGeminiKey();
    if (keyErr) {
      res.status(503).json({ error: keyErr });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'No resume file uploaded. Please select a PDF or DOCX file.' });
      return;
    }

    const fileName = req.file.originalname || 'resume';
    const ext = path.extname(fileName).toLowerCase();
    let rawText = '';

    if (ext === '.pdf' || req.file.mimetype === 'application/pdf') {
      const parser = new PDFParse({ data: req.file.buffer });
      try {
        const textResult = await parser.getText();
        rawText = textResult.text || '';
      } finally {
        await parser.destroy();
      }
    } else if (
      ext === '.docx' ||
      req.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const result = await mammoth.extractRawText({ buffer: req.file.buffer });
      rawText = result.value || '';
    } else if (ext === '.txt' || req.file.mimetype.startsWith('text/')) {
      rawText = req.file.buffer.toString('utf-8');
    } else {
      res.status(400).json({ error: 'Unsupported file format. Please upload a PDF, DOCX, or TXT resume.' });
      return;
    }

    const cleanedText = rawText.replace(/\s+/g, ' ').trim();
    if (cleanedText.length < 40) {
      res.status(400).json({ error: 'Could not extract readable text from this resume file.' });
      return;
    }

    const excerpt = cleanedText.slice(0, 7800);

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Extract a structured candidate profile from this resume text:\n\n${excerpt}`,
      config: {
        systemInstruction:
          'You are a precise resume parser. Extract factual skills, projects, internships/work experience, and education from the provided resume text. Keep items concise and faithful to the source text without inventing details.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            candidateName: { type: Type.STRING },
            targetRole: { type: Type.STRING },
            summary: { type: Type.STRING },
            skills: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            projects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  role: { type: Type.STRING },
                  technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                  impact: { type: Type.STRING },
                },
                required: ['name', 'role', 'technologies', 'impact'],
              },
            },
            experience: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  company: { type: Type.STRING },
                  duration: { type: Type.STRING },
                  highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'company', 'duration', 'highlights'],
              },
            },
            education: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  degree: { type: Type.STRING },
                  institution: { type: Type.STRING },
                  year: { type: Type.STRING },
                },
                required: ['degree', 'institution', 'year'],
              },
            },
          },
          required: ['candidateName', 'targetRole', 'summary', 'skills', 'projects', 'experience', 'education'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({
      fileName: fileName.slice(0, 180),
      candidateName: String(parsed.candidateName || 'Candidate').slice(0, 110),
      targetRole: String(parsed.targetRole || 'Software Engineer').slice(0, 110),
      summary: String(parsed.summary || '').slice(0, 1900),
      skills: Array.isArray(parsed.skills) ? parsed.skills.slice(0, 35) : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects.slice(0, 12) : [],
      experience: Array.isArray(parsed.experience) ? parsed.experience.slice(0, 12) : [],
      education: Array.isArray(parsed.education) ? parsed.education.slice(0, 8) : [],
      rawTextExcerpt: excerpt,
    });
  } catch (error) {
    console.error('Resume parse error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to parse resume.',
    });
  }
});

// Audio Transcription via gemini-3.5-transcribe
app.post('/api/audio/transcribe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const keyErr = ensureGeminiKey();
    if (keyErr) {
      res.status(503).json({ error: keyErr });
      return;
    }

    const { audioBase64, mimeType } = req.body as { audioBase64?: string; mimeType?: string };
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'Missing recorded audio payload.' });
      return;
    }

    const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim();

    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: cleanMime,
              data: audioBase64,
            },
          },
          {
            text: 'Transcribe the spoken English verbatim, preserving natural filler utterances such as um, uh, like, you know, basically, actually, so, and I mean.',
          },
        ],
      },
    });

    res.json({ transcript: (response.text || '').trim() });
  } catch (error) {
    console.error('Audio transcription error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Audio transcription failed.',
    });
  }
});

// Text-to-Speech via gemini-3.8-flash-lite-tts (v1beta)
app.post('/api/tts/speak', requireAuth, async (req: AuthRequest, res) => {
  try {
    const keyErr = ensureGeminiKey();
    if (keyErr) {
      res.status(503).json({ error: keyErr });
      return;
    }

    const { text, voiceName, style } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };
    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text.slice(0, 1200),
              speechMetadata: {
                style: style || 'Calm, articulate executive interviewer and communication coach',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voiceName || 'Kore',
            },
          },
        },
      },
    });

    const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioBase64) {
      res.status(502).json({ error: 'TTS model returned empty audio.' });
      return;
    }

    res.json({ audioBase64, mimeType: 'audio/wav' });
  } catch (error) {
    console.error('TTS error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Speech synthesis failed.',
    });
  }
});

// Comprehensive Post-Session Speech & Delivery Evaluation
app.post('/api/coaching/evaluate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const keyErr = ensureGeminiKey();
    if (keyErr) {
      res.status(503).json({ error: keyErr });
      return;
    }

    const body = req.body;
    const transcript = String(body.transcript || '').trim();
    const durationSec = Number(body.durationSec || 0);
    const wordCount = Number(body.wordCount || 0);
    const avgWpm = Number(body.avgWpm || 0);
    const rawFillerCount = Number(body.fillerCount || 0);
    const rawFillersPerMin = Number(body.fillersPerMinute || 0);
    const avgPauseSec = Number(body.avgPauseSec || 0);
    const pitchMeanHz = Number(body.pitchMeanHz || 0);
    const pitchVariationScore = Number(body.pitchVariationScore || 0);
    const vocalEnergyScore = Number(body.vocalEnergyScore || 0);
    const monotonyIndex = Number(body.monotonyIndex || 0);
    const risingEndingsPct = Number(body.risingEndingsPct || 0);
    const fallingEndingsPct = Number(body.fallingEndingsPct || 0);
    const eyeContactPct = Number(body.eyeContactPct || 0);
    const faceVisibilityPct = Number(body.faceVisibilityPct || 0);
    const gazeAwayCount = Number(body.gazeAwayCount || 0);
    const expressionVariationScore = Number(body.expressionVariationScore || 0);
    const webcamEnabled = Boolean(body.webcamEnabled);
    const scenario = String(body.scenario || 'General Speaking Practice');
    const category = String(body.category || 'Speaking Coach');
    const sessionType = String(body.sessionType || 'speaking_coach');
    const promptText = String(body.promptText || '');
    const recommendedStructure = Array.isArray(body.recommendedStructure)
      ? body.recommendedStructure
      : [];
    const wordTimestamps = Array.isArray(body.wordTimestamps) ? body.wordTimestamps.slice(0, 120) : [];

    if (!transcript || wordCount < 3) {
      res.status(400).json({
        error: 'Not enough spoken words were captured to evaluate. Please speak for at least a few seconds.',
      });
      return;
    }

    const evalPrompt = `
Evaluate this English speaking / interview session objectively using the real acoustic, vision, and transcript measurements below.

Context:
- Session Type: ${sessionType}
- Scenario: ${scenario}
- Category: ${category}
- Prompt / Question: ${promptText || 'Open speaking practice'}
${recommendedStructure.length ? `- Recommended Answer Structure: ${recommendedStructure.join(' -> ')}` : ''}

Measured Delivery Telemetry:
- Duration: ${durationSec}s
- Word Count: ${wordCount}
- Average Speaking Pace: ${avgWpm} WPM
- Raw Filler Candidates Detected: ${rawFillerCount} (${rawFillersPerMin}/min)
- Average Pause Duration: ${avgPauseSec}s
- Mean Vocal Pitch: ${pitchMeanHz} Hz
- Pitch Variation Score (0-100): ${pitchVariationScore}
- Vocal Energy Score (0-100): ${vocalEnergyScore}
- Monotony Index (0-100, higher=flatter): ${monotonyIndex}
- Sentence Endings Measured: ${fallingEndingsPct}% falling intonation, ${risingEndingsPct}% rising intonation
- Webcam Analysis Enabled: ${webcamEnabled}
${
  webcamEnabled
    ? `- Eye Contact Consistency: ${eyeContactPct}% | Face Visibility: ${faceVisibilityPct}% | Look-Away Events: ${gazeAwayCount} | Facial Expression Variation: ${expressionVariationScore}/100`
    : ''
}

Sample Word Timestamps (sec): ${JSON.stringify(wordTimestamps.slice(0, 50))}

Full Verbatim Transcript:
"""
${transcript.slice(0, 15000)}
"""

Instructions:
1. Distinguish UNNECESSARY filler words ("like", "so", "actually", "basically", "um", "uh", "you know", "I mean") from natural grammatical usage (e.g. "I worked like a lead", "so that the API scaled"). Report adjustedUnnecessaryFillerCount and explain in contextualFillerNotes.
2. Evaluate sentence-ending intonation according to sentence structure and communicative intent (statements should typically use controlled falling intonation; yes/no questions or list continuations legitimately use rising intonation—do not assume every sentence must end falling).
3. For visual metrics (if enabled), treat them strictly as behavioral coaching indicators (gaze consistency, camera orientation, facial animation)—never make psychological, honesty, or personality claims.
4. Score clarityGrammarScore (0-100) and structureRelevanceScore (0-100) rigorously based on transcript evidence.
5. Provide timestampedFeedback (2 to 6 items) quoting real phrases from the transcript with approximate timeSec.
6. Provide strongestAspects (2-4), weakestAspects (2-4), concrete actionable suggestions (3-5), recommendedExercises (2-3), and an improvedAnswerExample tailored to the speaker's actual topic.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: evalPrompt,
      config: {
        systemInstruction:
          'You are an expert English communication and interview coach. Give honest, specific, evidence-backed coaching grounded strictly in the user transcript and telemetry.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            adjustedUnnecessaryFillerCount: { type: Type.INTEGER },
            contextualFillerNotes: { type: Type.STRING },
            clarityGrammarScore: { type: Type.INTEGER },
            structureRelevanceScore: { type: Type.INTEGER },
            intonationAnalysis: { type: Type.STRING },
            strongestAspects: { type: Type.ARRAY, items: { type: Type.STRING } },
            weakestAspects: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedExercises: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvedAnswerExample: { type: Type.STRING },
            timestampedFeedback: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timeSec: { type: Type.NUMBER },
                  type: {
                    type: Type.STRING,
                    enum: ['pace', 'filler', 'intonation', 'eye_contact', 'clarity', 'strength'],
                  },
                  quote: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ['timeSec', 'type', 'quote', 'note'],
              },
            },
          },
          required: [
            'adjustedUnnecessaryFillerCount',
            'contextualFillerNotes',
            'clarityGrammarScore',
            'structureRelevanceScore',
            'intonationAnalysis',
            'strongestAspects',
            'weakestAspects',
            'suggestions',
            'recommendedExercises',
            'improvedAnswerExample',
            'timestampedFeedback',
          ],
        },
      },
    });

    const aiEval = JSON.parse(response.text || '{}');
    const adjustedFillerCount =
      typeof aiEval.adjustedUnnecessaryFillerCount === 'number'
        ? Math.max(0, Math.min(rawFillerCount + 5, aiEval.adjustedUnnecessaryFillerCount))
        : rawFillerCount;
    const adjustedFillersPerMin =
      durationSec > 0 ? Number(((adjustedFillerCount / durationSec) * 60).toFixed(1)) : 0;

    const clarityGrammarScore = clamp(Number(aiEval.clarityGrammarScore ?? 70));
    const structureRelevanceScore = clamp(Number(aiEval.structureRelevanceScore ?? 70));

    const scoring = computeTransparentScores({
      sessionType,
      scenario,
      avgWpm,
      fillersPerMinute: adjustedFillersPerMin,
      pitchVariationScore,
      vocalEnergyScore,
      monotonyIndex,
      eyeContactPct,
      faceVisibilityPct,
      expressionVariationScore,
      webcamEnabled,
      clarityGrammarScore,
      structureRelevanceScore,
    });

    res.json({
      adjustedFillerCount,
      adjustedFillersPerMin,
      overallScore: scoring.overallScore,
      speechClarityScore: clarityGrammarScore,
      answerStructureScore: structureRelevanceScore,
      timestampedFeedback: Array.isArray(aiEval.timestampedFeedback)
        ? aiEval.timestampedFeedback.slice(0, 12)
        : [],
      report: {
        strongestAspects: Array.isArray(aiEval.strongestAspects) ? aiEval.strongestAspects.slice(0, 5) : [],
        weakestAspects: Array.isArray(aiEval.weakestAspects) ? aiEval.weakestAspects.slice(0, 5) : [],
        suggestions: Array.isArray(aiEval.suggestions) ? aiEval.suggestions.slice(0, 6) : [],
        recommendedExercises: Array.isArray(aiEval.recommendedExercises)
          ? aiEval.recommendedExercises.slice(0, 4)
          : [],
        improvedAnswerExample: String(aiEval.improvedAnswerExample || '').slice(0, 2500),
        intonationAnalysis: String(aiEval.intonationAnalysis || '').slice(0, 1200),
        contextualFillerNotes: String(aiEval.contextualFillerNotes || '').slice(0, 1000),
        subScores: scoring.subScores,
        scoringWeights: scoring.scoringWeights,
      },
    });
  } catch (error) {
    console.error('Coaching evaluation error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to evaluate speaking session.',
    });
  }
});

// Interactive AI Interviewer: Next Question & Adaptive Follow-up
app.post('/api/interview/next', requireAuth, async (req: AuthRequest, res) => {
  try {
    const keyErr = ensureGeminiKey();
    if (keyErr) {
      res.status(503).json({ error: keyErr });
      return;
    }

    const {
      category,
      targetRole,
      jobDescription,
      resumeProfile,
      turns,
      questionIndex,
      totalQuestions,
    } = req.body as {
      category: string;
      targetRole: string;
      jobDescription?: string;
      resumeProfile?: Record<string, unknown> | null;
      turns: Array<{ role: string; text: string }>;
      questionIndex: number;
      totalQuestions: number;
    };

    const isFirst = !turns || turns.length === 0;
    const prompt = `
You are conducting a realistic ${category} job interview for the role: "${targetRole}".
Current progress: Question ${questionIndex} of ${totalQuestions}.

${resumeProfile ? `Candidate Resume Profile:\n${JSON.stringify(resumeProfile).slice(0, 5000)}` : 'No resume uploaded; ask strong role-relevant questions.'}
${jobDescription ? `Target Job Description:\n${jobDescription.slice(0, 2500)}` : ''}

Conversation History:
${isFirst ? '(Interview starting now)' : turns.map((t) => `${t.role.toUpperCase()}: ${t.text}`).join('\n')}

Rules:
- Ask ONE focused question at a time.
- If candidate just answered, provide a 1-sentence natural interviewer acknowledgment + a brief coaching note on their last answer's relevance/structure (turnFeedback), then ask either an adaptive follow-up probe OR the next distinct question tailored to their resume projects, skills, or experience.
- Adapt difficulty ('Foundation', 'Intermediate', 'Deep-Dive') based on depth of previous answer.
- Set isComplete: true ONLY if questionIndex > totalQuestions.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a sharp, realistic, supportive professional interviewer. Keep questions crisp, conversational, and directly grounded in the candidate resume and target role.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            acknowledgment: { type: Type.STRING },
            question: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['Foundation', 'Intermediate', 'Deep-Dive'] },
            focusTopic: { type: Type.STRING },
            turnFeedback: { type: Type.STRING },
            isFollowUp: { type: Type.BOOLEAN },
            isComplete: { type: Type.BOOLEAN },
          },
          required: [
            'acknowledgment',
            'question',
            'difficulty',
            'focusTopic',
            'turnFeedback',
            'isFollowUp',
            'isComplete',
          ],
        },
      },
    });

    const data = JSON.parse(response.text || '{}');
    res.json(data);
  } catch (error) {
    console.error('Interview turn error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to generate next interview question.',
    });
  }
});

// Personalized 3-Pillar Improvement Plan Generator
app.post('/api/plan/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const keyErr = ensureGeminiKey();
    if (keyErr) {
      res.status(503).json({ error: keyErr });
      return;
    }

    const { sessionsSummary, targetRole } = req.body as {
      sessionsSummary: Array<Record<string, unknown>>;
      targetRole?: string;
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `
Analyze this speaker's recent session metrics and create a personalized improvement plan.
Target Role: ${targetRole || 'Professional Communicator'}
Recent Sessions Metrics:
${JSON.stringify(sessionsSummary.slice(0, 15))}

Identify the TOP 3 most important areas needing improvement based on real numbers (WPM, fillers/min, pitch variation, monotony, falling/rising sentence-end intonation, eye contact %, answer structure).
Generate 6 measurable exercises across categories ('Speaking Pace', 'Filler Reduction', 'Voice Modulation', 'Eye Contact', 'Reading Aloud', 'Interview Structure') with realistic currentBaseline and targetValue numbers.
`,
      config: {
        systemInstruction:
          'You are an executive communication coach designing a measurable, data-driven weekly training plan.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            focusAreas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  area: { type: Type.STRING },
                  currentMetric: { type: Type.STRING },
                  targetMetric: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['area', 'currentMetric', 'targetMetric', 'rationale'],
              },
            },
            weeklyGoalSummary: { type: Type.STRING },
            exercises: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    enum: [
                      'Speaking Pace',
                      'Filler Reduction',
                      'Voice Modulation',
                      'Eye Contact',
                      'Reading Aloud',
                      'Interview Structure',
                    ],
                  },
                  focusMetric: { type: Type.STRING },
                  currentBaseline: { type: Type.NUMBER },
                  targetValue: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  instructions: { type: Type.STRING },
                  promptTopic: { type: Type.STRING },
                },
                required: [
                  'id',
                  'title',
                  'category',
                  'focusMetric',
                  'currentBaseline',
                  'targetValue',
                  'unit',
                  'durationMinutes',
                  'instructions',
                  'promptTopic',
                ],
              },
            },
          },
          required: ['focusAreas', 'weeklyGoalSummary', 'exercises'],
        },
      },
    });

    const plan = JSON.parse(response.text || '{}');
    res.json({
      focusAreas: Array.isArray(plan.focusAreas) ? plan.focusAreas.slice(0, 3) : [],
      weeklyGoalSummary: String(plan.weeklyGoalSummary || '').slice(0, 480),
      exercises: Array.isArray(plan.exercises)
        ? plan.exercises.slice(0, 8).map((ex: Record<string, unknown>, i: number) => ({
            ...ex,
            id: String(ex.id || `ex_${i + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_'),
          }))
        : [],
    });
  } catch (error) {
    console.error('Improvement plan generation error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to generate improvement plan.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vocalytics server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
