import type { PacingPoint, WordTimestamp } from '../types';

export const FILLER_SINGLE_WORDS = new Set([
  'um',
  'uh',
  'er',
  'ah',
  'like',
  'basically',
  'actually',
  'so',
  'literally',
]);

export const FILLER_PHRASES = ['you know', 'i mean', 'kind of', 'sort of'];

export interface LiveSpeechSnapshot {
  elapsedSec: number;
  currentWpm: number;
  avgWpm: number;
  wordCount: number;
  fillerCount: number;
  fillersPerMinute: number;
  fillerBreakdown: Record<string, number>;
  pitchHz: number;
  pitchMeanHz: number;
  pitchVariationScore: number;
  vocalEnergyScore: number;
  monotonyIndex: number;
  risingEndingsPct: number;
  fallingEndingsPct: number;
  avgPauseSec: number;
  liveTranscript: string;
  interimTranscript: string;
  wordTimestamps: WordTimestamp[];
  lastIntonationLabel: 'Falling' | 'Rising' | 'Level' | 'Calibrating';
}

export function detectFillersInText(text: string): {
  total: number;
  breakdown: Record<string, number>;
} {
  const normalized = text
    .toLowerCase()
    .replace(/[^\w\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return { total: 0, breakdown: {} };

  const breakdown: Record<string, number> = {};
  let total = 0;

  let remaining = normalized;
  for (const phrase of FILLER_PHRASES) {
    const regex = new RegExp(`\\b${phrase}\\b`, 'g');
    const matches = remaining.match(regex);
    if (matches && matches.length > 0) {
      breakdown[phrase] = (breakdown[phrase] || 0) + matches.length;
      total += matches.length;
      remaining = remaining.replace(regex, ' ');
    }
  }

  const tokens = remaining.split(' ').filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    if (FILLER_SINGLE_WORDS.has(w)) {
      // Basic local contextual filter: "so" or "like" at start of pause or repeated is stronger candidate
      if (w === 'so' && i > 0 && tokens[i - 1] !== 'and') {
        continue; // Let Gemini do deep contextual verification for mid-sentence "so"
      }
      breakdown[w] = (breakdown[w] || 0) + 1;
      total += 1;
    }
  }

  return { total, breakdown };
}

/**
 * Autocorrelation fundamental frequency (F0) estimator for human voice (65 Hz - 360 Hz).
 */
export function estimatePitchHz(buffer: Float32Array, sampleRate: number): {
  pitchHz: number;
  rms: number;
} {
  const size = buffer.length;
  let rms = 0;
  for (let i = 0; i < size; i++) {
    rms += buffer[i] * buffer[i];
  }
  rms = Math.sqrt(rms / size);
  if (rms < 0.014) {
    return { pitchHz: 0, rms };
  }

  const minLag = Math.floor(sampleRate / 360);
  const maxLag = Math.floor(sampleRate / 65);
  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag && lag < size / 2; lag++) {
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < size - lag; i++) {
      const a = buffer[i];
      const b = buffer[i + lag];
      num += a * b;
      denA += a * a;
      denB += b * b;
    }
    const denom = Math.sqrt(denA * denB);
    const corr = denom > 0 ? num / denom : 0;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  if (bestCorr > 0.62 && bestLag > 0) {
    return { pitchHz: Math.round(sampleRate / bestLag), rms };
  }
  return { pitchHz: 0, rms };
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export class SpeechAudioSession {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recognition: SpeechRecognitionLike | null = null;
  private active = false;
  private startMs = 0;
  private timerId: number | null = null;

  private finalTranscript = '';
  private interimTranscript = '';
  private wordTimestamps: WordTimestamp[] = [];
  private pitchHistory: number[] = [];
  private energyHistory: number[] = [];
  private currentPhrasePitches: number[] = [];
  private risingEndings = 0;
  private fallingEndings = 0;
  private levelEndings = 0;
  private lastIntonationLabel: 'Falling' | 'Rising' | 'Level' | 'Calibrating' = 'Calibrating';

  private inVoicedSpeech = false;
  private lastVoicedMs = 0;
  private pauseDurationsSec: number[] = [];
  private timeline: PacingPoint[] = [];
  private lastTimelineSec = -1;

  public start(
    stream: MediaStream,
    onTick: (snapshot: LiveSpeechSnapshot, timeline: PacingPoint[]) => void,
    onSpeechWarning?: (msg: string) => void,
  ): void {
    this.active = true;
    this.startMs = performance.now();
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.wordTimestamps = [];
    this.pitchHistory = [];
    this.energyHistory = [];
    this.currentPhrasePitches = [];
    this.risingEndings = 0;
    this.fallingEndings = 0;
    this.levelEndings = 0;
    this.lastIntonationLabel = 'Calibrating';
    this.pauseDurationsSec = [];
    this.timeline = [];
    this.lastTimelineSec = -1;
    this.recordedChunks = [];
    this.inVoicedSpeech = false;
    this.lastVoicedMs = this.startMs;

    // 1. Web Audio API acoustic pipeline
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    this.source = this.audioCtx.createMediaStreamSource(stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.source.connect(this.analyser);

    // 2. MediaRecorder backup for server-side gemini-3.5-transcribe
    try {
      const audioOnlyStream = new MediaStream(stream.getAudioTracks());
      this.mediaRecorder = new MediaRecorder(audioOnlyStream);
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };
      this.mediaRecorder.start(1000);
    } catch {
      // MediaRecorder optional if browser restricts mimeType
    }

    // 3. Browser Web Speech API for low-latency live transcription
    const Win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecCtor = Win.SpeechRecognition || Win.webkitSpeechRecognition;
    if (RecCtor) {
      const rec = new RecCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const chunk = result[0]?.transcript || '';
          if (result.isFinal) {
            const cleaned = chunk.trim();
            if (cleaned) {
              this.finalTranscript = this.finalTranscript
                ? `${this.finalTranscript} ${cleaned}`
                : cleaned;
              const nowSec = Number(((performance.now() - this.startMs) / 1000).toFixed(1));
              const words = cleaned.split(/\s+/).filter(Boolean);
              words.forEach((w, idx) => {
                const lower = w.toLowerCase().replace(/[^\w']/g, '');
                this.wordTimestamps.push({
                  word: w,
                  timeSec: Number((Math.max(0, nowSec - (words.length - idx) * 0.35)).toFixed(1)),
                  isFillerCandidate: FILLER_SINGLE_WORDS.has(lower),
                });
              });
            }
          } else {
            interim += chunk;
          }
        }
        this.interimTranscript = interim.trim();
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed') {
          onSpeechWarning?.('Microphone speech recognition permission denied.');
        }
      };

      rec.onend = () => {
        if (this.active) {
          try {
            rec.start();
          } catch {
            // ignore restart race
          }
        }
      };

      try {
        rec.start();
        this.recognition = rec;
      } catch {
        onSpeechWarning?.('Live browser transcription unavailable; post-session AI transcription will process your audio.');
      }
    } else {
      onSpeechWarning?.('Live speech recognition not supported in this browser; post-session AI transcription will transcribe your recording.');
    }

    // 4. Acoustic & metrics sampling loop (every 125ms)
    const sampleBuffer = new Float32Array(this.analyser.fftSize);
    this.timerId = window.setInterval(() => {
      if (!this.active || !this.analyser || !this.audioCtx) return;
      this.analyser.getFloatTimeDomainData(sampleBuffer);
      const nowMs = performance.now();
      const elapsedSec = Math.max(0.1, (nowMs - this.startMs) / 1000);
      const { pitchHz, rms } = estimatePitchHz(sampleBuffer, this.audioCtx.sampleRate);

      const energyNorm = Math.min(100, Math.round(rms * 420));
      if (rms > 0.012) {
        this.energyHistory.push(energyNorm);
        if (!this.inVoicedSpeech) {
          const gapSec = (nowMs - this.lastVoicedMs) / 1000;
          if (this.lastVoicedMs > this.startMs && gapSec >= 0.35 && gapSec <= 8) {
            this.pauseDurationsSec.push(gapSec);
          }
          this.inVoicedSpeech = true;
        }
        this.lastVoicedMs = nowMs;
        if (pitchHz > 0) {
          this.pitchHistory.push(pitchHz);
          this.currentPhrasePitches.push(pitchHz);
        }
      } else if (this.inVoicedSpeech && nowMs - this.lastVoicedMs > 420) {
        // Phrase ended -> inspect sentence-ending pitch contour
        this.inVoicedSpeech = false;
        if (this.currentPhrasePitches.length >= 4) {
          const phraseMean =
            this.currentPhrasePitches.reduce((a, b) => a + b, 0) /
            this.currentPhrasePitches.length;
          const tail = this.currentPhrasePitches.slice(-2);
          const tailMean = tail.reduce((a, b) => a + b, 0) / tail.length;
          const pctDelta = ((tailMean - phraseMean) / phraseMean) * 100;
          if (pctDelta >= 5.5) {
            this.risingEndings++;
            this.lastIntonationLabel = 'Rising';
          } else if (pctDelta <= -4.5) {
            this.fallingEndings++;
            this.lastIntonationLabel = 'Falling';
          } else {
            this.levelEndings++;
            this.lastIntonationLabel = 'Level';
          }
        }
        this.currentPhrasePitches = [];
      }

      const combinedText = `${this.finalTranscript} ${this.interimTranscript}`.trim();
      const words = combinedText ? combinedText.split(/\s+/).filter(Boolean) : [];
      const wordCount = words.length;
      const avgWpm = elapsedSec > 1 ? Math.round((wordCount / elapsedSec) * 60) : 0;

      // Rolling 15-second window WPM
      const windowStartSec = Math.max(0, elapsedSec - 15);
      const recentFinalWords = this.wordTimestamps.filter((w) => w.timeSec >= windowStartSec).length;
      const interimWords = this.interimTranscript ? this.interimTranscript.split(/\s+/).filter(Boolean).length : 0;
      const windowSpan = Math.min(15, Math.max(3, elapsedSec));
      const currentWpm = Math.round(((recentFinalWords + interimWords) / windowSpan) * 60);

      const fillers = detectFillersInText(combinedText);
      const fillersPerMinute =
        elapsedSec > 2 ? Number(((fillers.total / elapsedSec) * 60).toFixed(1)) : 0;

      const pitchMeanHz = this.pitchHistory.length
        ? Math.round(this.pitchHistory.reduce((a, b) => a + b, 0) / this.pitchHistory.length)
        : 0;
      let pitchStd = 0;
      if (this.pitchHistory.length > 3 && pitchMeanHz > 0) {
        const variance =
          this.pitchHistory.reduce((acc, p) => acc + (p - pitchMeanHz) ** 2, 0) /
          this.pitchHistory.length;
        pitchStd = Math.sqrt(variance);
      }
      // Healthy expressive conversational std is ~18-38 Hz
      const pitchVariationScore = Math.min(100, Math.round((pitchStd / 30) * 100));
      const monotonyIndex = Math.max(0, Math.min(100, 100 - pitchVariationScore));
      const vocalEnergyScore = this.energyHistory.length
        ? Math.min(
            100,
            Math.round(
              (this.energyHistory.reduce((a, b) => a + b, 0) / this.energyHistory.length) * 1.35,
            ),
          )
        : 0;

      const totalEndings = this.risingEndings + this.fallingEndings + this.levelEndings;
      const risingEndingsPct = totalEndings
        ? Math.round((this.risingEndings / totalEndings) * 100)
        : 0;
      const fallingEndingsPct = totalEndings
        ? Math.round((this.fallingEndings / totalEndings) * 100)
        : 0;

      const avgPauseSec = this.pauseDurationsSec.length
        ? Number(
            (
              this.pauseDurationsSec.reduce((a, b) => a + b, 0) /
              this.pauseDurationsSec.length
            ).toFixed(2),
          )
        : 0;

      const secFloor = Math.floor(elapsedSec);
      if (secFloor > this.lastTimelineSec && secFloor % 2 === 0 && this.timeline.length < 115) {
        this.lastTimelineSec = secFloor;
        this.timeline.push({
          sec: secFloor,
          wpm: currentWpm || avgWpm,
          pitchHz: pitchHz || pitchMeanHz,
          energy: energyNorm,
          eyeContact: 100, // Merged by UI with VisionEngine reading
        });
      }

      onTick(
        {
          elapsedSec: Number(elapsedSec.toFixed(1)),
          currentWpm,
          avgWpm,
          wordCount,
          fillerCount: fillers.total,
          fillersPerMinute,
          fillerBreakdown: fillers.breakdown,
          pitchHz,
          pitchMeanHz,
          pitchVariationScore,
          vocalEnergyScore,
          monotonyIndex,
          risingEndingsPct,
          fallingEndingsPct,
          avgPauseSec,
          liveTranscript: this.finalTranscript,
          interimTranscript: this.interimTranscript,
          wordTimestamps: this.wordTimestamps,
          lastIntonationLabel: this.lastIntonationLabel,
        },
        this.timeline,
      );
    }, 150);
  }

  public async stop(): Promise<{
    audioBlob: Blob | null;
    transcript: string;
    wordTimestamps: WordTimestamp[];
    timeline: PacingPoint[];
  }> {
    this.active = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }

    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }

    let audioBlob: Blob | null = null;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      audioBlob = await new Promise<Blob | null>((resolve) => {
        if (!this.mediaRecorder) {
          resolve(null);
          return;
        }
        this.mediaRecorder.onstop = () => {
          const mime = this.mediaRecorder?.mimeType || 'audio/webm';
          resolve(this.recordedChunks.length ? new Blob(this.recordedChunks, { type: mime }) : null);
        };
        try {
          this.mediaRecorder.stop();
        } catch {
          resolve(null);
        }
      });
    }

    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.audioCtx) {
      try {
        await this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }

    const transcript = `${this.finalTranscript} ${this.interimTranscript}`.trim();
    return {
      audioBlob,
      transcript,
      wordTimestamps: this.wordTimestamps,
      timeline: this.timeline,
    };
  }
}
