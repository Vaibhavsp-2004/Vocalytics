import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export interface LiveVisionMetrics {
  engineMode: 'mediapipe' | 'canvas_fallback' | 'initializing' | 'disabled';
  faceVisible: boolean;
  lookingAtCamera: boolean;
  headYawDeg: number;
  headPitchDeg: number;
  eyeContactPct: number;
  faceVisibilityPct: number;
  gazeAwayCount: number;
  expressionVariationScore: number;
  gazeDirectionLabel: 'Center' | 'Left' | 'Right' | 'Up/Down' | 'Face Not Visible';
  behavioralCue: string;
}

export class VisionCoachEngine {
  private landmarker: FaceLandmarker | null = null;
  private mode: 'mediapipe' | 'canvas_fallback' | 'initializing' = 'initializing';
  private active = false;
  private rafTimer: number | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;

  private totalFrames = 0;
  private faceVisibleFrames = 0;
  private eyeContactFrames = 0;
  private gazeAwayCount = 0;
  private consecutiveAwayFrames = 0;
  private currentlyCountedAway = false;
  private expressionSignals: number[] = [];
  private prevFrameLuma: Float32Array | null = null;

  public async init(): Promise<'mediapipe' | 'canvas_fallback'> {
    if (this.landmarker) {
      this.mode = 'mediapipe';
      return 'mediapipe';
    }
    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm');
      this.landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        runningMode: 'VIDEO',
        numFaces: 1,
      });
      this.mode = 'mediapipe';
      return 'mediapipe';
    } catch {
      // Fallback to real canvas pixel-level luminance/motion/centering analysis if WebGL or model download is restricted
      this.mode = 'canvas_fallback';
      return 'canvas_fallback';
    }
  }

  public start(
    videoEl: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement | null,
    onMetrics: (metrics: LiveVisionMetrics) => void,
  ): void {
    this.active = true;
    this.totalFrames = 0;
    this.faceVisibleFrames = 0;
    this.eyeContactFrames = 0;
    this.gazeAwayCount = 0;
    this.consecutiveAwayFrames = 0;
    this.currentlyCountedAway = false;
    this.expressionSignals = [];
    this.prevFrameLuma = null;

    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCanvas.width = 160;
      this.offscreenCanvas.height = 120;
    }

    const processFrame = () => {
      if (!this.active) return;
      if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
        const metrics =
          this.mode === 'mediapipe' && this.landmarker
            ? this.runMediaPipeFrame(videoEl, overlayCanvas)
            : this.runCanvasFallbackFrame(videoEl, overlayCanvas);
        onMetrics(metrics);
      }
      this.rafTimer = window.setTimeout(processFrame, 120);
    };

    processFrame();
  }

  private runMediaPipeFrame(
    videoEl: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement | null,
  ): LiveVisionMetrics {
    this.totalFrames++;
    const now = performance.now();
    const res = this.landmarker!.detectForVideo(videoEl, now);

    const ctx = overlayCanvas?.getContext('2d');
    if (overlayCanvas && ctx) {
      if (overlayCanvas.width !== videoEl.videoWidth) {
        overlayCanvas.width = videoEl.videoWidth;
        overlayCanvas.height = videoEl.videoHeight;
      }
      ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    }

    const landmarks = res.faceLandmarks?.[0];
    if (!landmarks || landmarks.length < 468) {
      this.consecutiveAwayFrames++;
      if (this.consecutiveAwayFrames >= 7 && !this.currentlyCountedAway) {
        this.gazeAwayCount++;
        this.currentlyCountedAway = true;
      }
      return this.buildMetrics(false, false, 0, 0, 'Face Not Visible', 'Center your face within the camera frame.');
    }

    this.faceVisibleFrames++;

    // Estimate head yaw & pitch from key facial landmarks (nose tip 1, left cheek 234, right cheek 454, forehead 10, chin 152)
    const nose = landmarks[1];
    const leftCheek = landmarks[234];
    const rightCheek = landmarks[454];
    const forehead = landmarks[10];
    const chin = landmarks[152];

    const faceWidth = Math.max(0.05, Math.abs(rightCheek.x - leftCheek.x));
    const faceMidX = (leftCheek.x + rightCheek.x) / 2;
    const yawRatio = (nose.x - faceMidX) / (faceWidth / 2);
    const headYawDeg = Math.round(yawRatio * 42);

    const faceHeight = Math.max(0.05, Math.abs(chin.y - forehead.y));
    const faceMidY = (forehead.y + chin.y) / 2;
    const pitchRatio = (nose.y - faceMidY) / (faceHeight / 2);
    const headPitchDeg = Math.round((pitchRatio - 0.08) * 38);

    // Iris gaze offset if iris landmarks (468..477) are present
    let gazeOffset = 0;
    if (landmarks.length >= 474) {
      const leftEyeOuter = landmarks[33];
      const leftEyeInner = landmarks[133];
      const leftIris = landmarks[468];
      const eyeW = Math.max(0.005, Math.abs(leftEyeInner.x - leftEyeOuter.x));
      const eyeCenter = (leftEyeOuter.x + leftEyeInner.x) / 2;
      gazeOffset = (leftIris.x - eyeCenter) / eyeW;
    }

    let gazeDirectionLabel: LiveVisionMetrics['gazeDirectionLabel'] = 'Center';
    if (headYawDeg < -16 || gazeOffset < -0.18) {
      gazeDirectionLabel = 'Left';
    } else if (headYawDeg > 16 || gazeOffset > 0.18) {
      gazeDirectionLabel = 'Right';
    } else if (Math.abs(headPitchDeg) > 16) {
      gazeDirectionLabel = 'Up/Down';
    }

    const lookingAtCamera = gazeDirectionLabel === 'Center';
    if (lookingAtCamera) {
      this.eyeContactFrames++;
      this.consecutiveAwayFrames = 0;
      this.currentlyCountedAway = false;
    } else {
      this.consecutiveAwayFrames++;
      if (this.consecutiveAwayFrames >= 7 && !this.currentlyCountedAway) {
        this.gazeAwayCount++;
        this.currentlyCountedAway = true;
      }
    }

    // Track facial expression movement variance via blendshapes (jawOpen, mouthSmile, browInnerUp)
    const cats = res.faceBlendshapes?.[0]?.categories;
    if (cats) {
      let exprSum = 0;
      for (const c of cats) {
        if (
          c.categoryName === 'mouthSmileLeft' ||
          c.categoryName === 'mouthSmileRight' ||
          c.categoryName === 'browInnerUp' ||
          c.categoryName === 'jawOpen'
        ) {
          exprSum += c.score;
        }
      }
      this.expressionSignals.push(exprSum);
    }

    // Draw clean subtle alignment reticle on overlay canvas
    if (overlayCanvas && ctx) {
      const minX = Math.min(...landmarks.map((p) => p.x)) * overlayCanvas.width;
      const maxX = Math.max(...landmarks.map((p) => p.x)) * overlayCanvas.width;
      const minY = Math.min(...landmarks.map((p) => p.y)) * overlayCanvas.height;
      const maxY = Math.max(...landmarks.map((p) => p.y)) * overlayCanvas.height;

      ctx.strokeStyle = lookingAtCamera ? 'rgba(22, 163, 74, 0.7)' : 'rgba(217, 119, 6, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(minX - 10, minY - 12, maxX - minX + 20, maxY - minY + 24);

      // Subtle eye-point indicators
      ctx.fillStyle = lookingAtCamera ? 'rgba(37, 99, 235, 0.85)' : 'rgba(217, 119, 6, 0.9)';
      const irisIndices = landmarks.length >= 474 ? [468, 473] : [33, 263];
      for (const idx of irisIndices) {
        const pt = landmarks[idx];
        ctx.beginPath();
        ctx.arc(pt.x * overlayCanvas.width, pt.y * overlayCanvas.height, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const cue = lookingAtCamera
      ? 'Steady camera orientation and gaze alignment.'
      : `Gaze shifted ${gazeDirectionLabel.toLowerCase()} — return focus toward the webcam lens.`;

    return this.buildMetrics(true, lookingAtCamera, headYawDeg, headPitchDeg, gazeDirectionLabel, cue);
  }

  private runCanvasFallbackFrame(
    videoEl: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement | null,
  ): LiveVisionMetrics {
    this.totalFrames++;
    const canvas = this.offscreenCanvas!;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return this.buildMetrics(false, false, 0, 0, 'Face Not Visible', 'Initializing camera frame analysis.');
    }

    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    // Detect centered subject presence & motion via center-weighted luminance and skin-chroma heuristic
    const lumaArr = new Float32Array(canvas.width * canvas.height);
    let centerForegroundPixels = 0;
    let totalCenterPixels = 0;
    let weightedX = 0;

    for (let y = 16; y < canvas.height - 16; y++) {
      for (let x = 24; x < canvas.width - 24; x++) {
        const idx = (y * canvas.width + x) * 4;
        const r = img[idx];
        const g = img[idx + 1];
        const b = img[idx + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        lumaArr[y * canvas.width + x] = luma;

        totalCenterPixels++;
        // Basic luminance contrast / skin-hue range check
        if (r > 60 && g > 40 && b > 25 && r > b && Math.abs(r - g) > 8) {
          centerForegroundPixels++;
          weightedX += x;
        }
      }
    }

    const coverage = totalCenterPixels > 0 ? centerForegroundPixels / totalCenterPixels : 0;
    const faceVisible = coverage > 0.05;
    let headYawDeg = 0;
    let lookingAtCamera = false;
    let gazeLabel: LiveVisionMetrics['gazeDirectionLabel'] = 'Face Not Visible';

    if (faceVisible) {
      this.faceVisibleFrames++;
      const centroidX = weightedX / Math.max(1, centerForegroundPixels);
      const offsetNorm = (centroidX - canvas.width / 2) / (canvas.width / 2);
      headYawDeg = Math.round(offsetNorm * 35);
      lookingAtCamera = Math.abs(headYawDeg) <= 15;
      gazeLabel = lookingAtCamera ? 'Center' : headYawDeg < 0 ? 'Left' : 'Right';
      if (lookingAtCamera) {
        this.eyeContactFrames++;
        this.consecutiveAwayFrames = 0;
        this.currentlyCountedAway = false;
      } else {
        this.consecutiveAwayFrames++;
        if (this.consecutiveAwayFrames >= 7 && !this.currentlyCountedAway) {
          this.gazeAwayCount++;
          this.currentlyCountedAway = true;
        }
      }

      if (this.prevFrameLuma) {
        let diffSum = 0;
        for (let i = 0; i < lumaArr.length; i += 4) {
          diffSum += Math.abs(lumaArr[i] - this.prevFrameLuma[i]);
        }
        this.expressionSignals.push(Math.min(2, diffSum / (lumaArr.length / 4) / 20));
      }
      this.prevFrameLuma = lumaArr;
    }

    if (overlayCanvas) {
      const octx = overlayCanvas.getContext('2d');
      if (octx) {
        if (overlayCanvas.width !== videoEl.videoWidth) {
          overlayCanvas.width = videoEl.videoWidth;
          overlayCanvas.height = videoEl.videoHeight;
        }
        octx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        if (faceVisible) {
          octx.strokeStyle = lookingAtCamera ? 'rgba(22, 163, 74, 0.6)' : 'rgba(217, 119, 6, 0.75)';
          octx.lineWidth = 2;
          const bw = overlayCanvas.width * 0.36;
          const bh = overlayCanvas.height * 0.56;
          octx.strokeRect(
            (overlayCanvas.width - bw) / 2,
            (overlayCanvas.height - bh) / 2,
            bw,
            bh,
          );
        }
      }
    }

    const cue = !faceVisible
      ? 'Face not clearly centered in frame.'
      : lookingAtCamera
        ? 'Centered framing and camera alignment active.'
        : 'Head orientation shifted off-center — align toward the lens.';

    return this.buildMetrics(faceVisible, lookingAtCamera, headYawDeg, 0, gazeLabel, cue);
  }

  private buildMetrics(
    faceVisible: boolean,
    lookingAtCamera: boolean,
    headYawDeg: number,
    headPitchDeg: number,
    gazeDirectionLabel: LiveVisionMetrics['gazeDirectionLabel'],
    behavioralCue: string,
  ): LiveVisionMetrics {
    const faceVisibilityPct = this.totalFrames
      ? Math.round((this.faceVisibleFrames / this.totalFrames) * 100)
      : 0;
    const eyeContactPct = this.faceVisibleFrames
      ? Math.round((this.eyeContactFrames / this.faceVisibleFrames) * 100)
      : 0;

    let expressionVariationScore = 50;
    if (this.expressionSignals.length > 5) {
      const mean =
        this.expressionSignals.reduce((a, b) => a + b, 0) / this.expressionSignals.length;
      const variance =
        this.expressionSignals.reduce((acc, v) => acc + (v - mean) ** 2, 0) /
        this.expressionSignals.length;
      const std = Math.sqrt(variance);
      expressionVariationScore = Math.min(100, Math.max(15, Math.round(std * 280)));
    }

    return {
      engineMode: this.mode,
      faceVisible,
      lookingAtCamera,
      headYawDeg,
      headPitchDeg,
      eyeContactPct,
      faceVisibilityPct,
      gazeAwayCount: this.gazeAwayCount,
      expressionVariationScore,
      gazeDirectionLabel,
      behavioralCue,
    };
  }

  public stop(): void {
    this.active = false;
    if (this.rafTimer !== null) {
      clearTimeout(this.rafTimer);
      this.rafTimer = null;
    }
  }
}
