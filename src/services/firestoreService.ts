import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CoachingSession,
  ExerciseCompletion,
  ImprovementPlan,
  ResumeProfile,
  UserProfile,
} from '../types';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const defaultProfile: UserProfile = {
      uid: user.uid,
      email: (user.email || 'user@example.com').slice(0, 250),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Speaker').slice(0, 115),
      targetRole: 'Software Engineer',
      experienceLevel: 'Early Career',
      targetWpmMin: 110,
      targetWpmMax: 145,
      enableWebcamAnalysis: true,
      saveTranscriptsOnly: true,
      theme: 'light',
    };

    await setDoc(ref, {
      ...defaultProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return defaultProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'targetRole'
      | 'experienceLevel'
      | 'targetWpmMin'
      | 'targetWpmMax'
      | 'enableWebcamAnalysis'
      | 'saveTranscriptsOnly'
      | 'theme'
    >
  >,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listResumes(uid: string): Promise<ResumeProfile[]> {
  const path = `users/${uid}/resumes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'resumes'),
      orderBy('createdAt', 'desc'),
      limit(10),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ResumeProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveResumeProfile(
  uid: string,
  profile: Omit<ResumeProfile, 'id' | 'userId' | 'createdAt'>,
): Promise<ResumeProfile> {
  const id = makeSafeId('res');
  const path = `users/${uid}/resumes/${id}`;
  try {
    const payload: ResumeProfile = {
      id,
      userId: uid,
      fileName: profile.fileName.slice(0, 195),
      candidateName: profile.candidateName.slice(0, 115),
      targetRole: profile.targetRole.slice(0, 115),
      summary: profile.summary.slice(0, 1950),
      skills: (profile.skills || []).slice(0, 38),
      projects: (profile.projects || []).slice(0, 12),
      experience: (profile.experience || []).slice(0, 12),
      education: (profile.education || []).slice(0, 8),
      rawTextExcerpt: (profile.rawTextExcerpt || '').slice(0, 7900),
    };
    await setDoc(doc(db, 'users', uid, 'resumes', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResumeProfile(uid: string, resumeId: string): Promise<void> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'resumes', resumeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSessions(uid: string, maxItems = 40): Promise<CoachingSession[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sessions'),
      orderBy('createdAt', 'desc'),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CoachingSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCoachingSession(
  uid: string,
  session: Omit<CoachingSession, 'id' | 'userId' | 'createdAt'>,
): Promise<CoachingSession> {
  const id = makeSafeId('sess');
  const path = `users/${uid}/sessions/${id}`;
  try {
    const bounded: CoachingSession = {
      ...session,
      id,
      userId: uid,
      scenario: session.scenario.slice(0, 155),
      category: session.category.slice(0, 75),
      promptText: session.promptText.slice(0, 1950),
      transcript: session.transcript.slice(0, 19500),
      pacingTimeline: (session.pacingTimeline || []).slice(0, 115),
      timestampedFeedback: (session.timestampedFeedback || []).slice(0, 35),
    };

    await setDoc(doc(db, 'users', uid, 'sessions', id), {
      ...bounded,
      createdAt: serverTimestamp(),
    });

    return bounded;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCoachingSession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getLatestImprovementPlan(uid: string): Promise<ImprovementPlan | null> {
  const path = `users/${uid}/improvementPlans`;
  try {
    const q = query(
      collection(db, 'users', uid, 'improvementPlans'),
      orderBy('updatedAt', 'desc'),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as ImprovementPlan;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveImprovementPlan(
  uid: string,
  plan: Omit<ImprovementPlan, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<ImprovementPlan> {
  const id = 'active_plan';
  const path = `users/${uid}/improvementPlans/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'improvementPlans', id);
    const existingSnap = await getDoc(ref);
    const payload: ImprovementPlan = {
      id,
      userId: uid,
      focusAreas: (plan.focusAreas || []).slice(0, 3),
      weeklyGoalSummary: (plan.weeklyGoalSummary || '').slice(0, 490),
      exercises: (plan.exercises || []).slice(0, 10),
    };

    if (existingSnap.exists()) {
      await updateDoc(ref, {
        focusAreas: payload.focusAreas,
        weeklyGoalSummary: payload.weeklyGoalSummary,
        exercises: payload.exercises,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listExerciseLogs(uid: string): Promise<ExerciseCompletion[]> {
  const path = `users/${uid}/exerciseLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'exerciseLogs'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExerciseCompletion);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExerciseLog(
  uid: string,
  log: Omit<ExerciseCompletion, 'id' | 'userId' | 'createdAt'>,
): Promise<ExerciseCompletion> {
  const id = makeSafeId('exlog');
  const path = `users/${uid}/exerciseLogs/${id}`;
  try {
    const payload: ExerciseCompletion = {
      ...log,
      id,
      userId: uid,
      exerciseId: log.exerciseId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120),
      exerciseTitle: log.exerciseTitle.slice(0, 195),
      focusMetric: log.focusMetric.slice(0, 75),
      notes: log.notes.slice(0, 950),
    };
    await setDoc(doc(db, 'users', uid, 'exerciseLogs', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAllUserData(uid: string): Promise<void> {
  const subcollections = ['sessions', 'resumes', 'improvementPlans', 'exerciseLogs'] as const;
  try {
    for (const sub of subcollections) {
      const q = query(collection(db, 'users', uid, sub), limit(100));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
