import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { postJson } from '../lib/api';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { SCORE_DISCLAIMER, type AnswerScores, type InterviewSession, type InterviewTurn } from '../types';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DEFAULT_AVATAR = '/src/assets/images/ai_interviewer_avatar_1798468588386.jpg';

const LANG_BCP47: Record<string, string> = {
  English: 'en-US',
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Arabic: 'ar-SA',
  Hindi: 'hi-IN',
  Urdu: 'ur-PK',
  Portuguese: 'pt-BR',
  Mandarin: 'zh-CN',
  Japanese: 'ja-JP',
};

const FEMALE_VOICE_PATTERNS = [
  /\bfemale\b/i,
  /\bwoman\b/i,
  /\b(aria|jenny|zira|sara|sarah|michelle|ava|emma|sonia|libby|clara|emily|natasha|neerja|swara|heera|priya|salma|zariyah|uzma|gul|elsa|denise|katja|amala|francisca|xiaoxiao|xiaoyi|nanami|ayumi|haruka|sabina|paloma|elena|helena|hedda|hortense|laura|hazel|susan|catherine|eva|monica|paulina|mia|ana|samantha|victoria|karen|moira|tessa|fiona|veena|lekha|zoe|nicky|allison|kate|serena|amelie|audrey|anna|petra|luciana|joana|kyoko|ting-?ting|meijia|sin-?ji|laila|mariam|julie|alice|chloe|sophie|olivia|hannah|grace|bella|maya|nora|isabella)\b/i,
];

const MALE_VOICE_PATTERNS = [
  /\bmale\b/i,
  /\bman\b/i,
  /\b(david|mark|george|daniel|alex|fred|oliver|arthur|james|ryan|guy|eric|christopher|roger|steffan|rishi|aaron|gordon|lee|thomas|nicolas|hans|stefan|jorge|diego|juan|carlos|pablo|henrique|otoya|maged|tarik|salman|madhur|prabhat|yunxi|yunjian|yunyang|kangkang|brian|andrew|william|liam|connor|sam|richard|bruce|ralph|albert|junior|reed)\b/i,
];

function isFemaleVoiceName(name: string): boolean {
  return FEMALE_VOICE_PATTERNS.some((re) => re.test(name));
}

function isMaleVoiceName(name: string): boolean {
  // Check explicit "female" first because "female" contains the substring "male"
  if (/\bfemale\b/i.test(name)) return false;
  return MALE_VOICE_PATTERNS.some((re) => re.test(name));
}

function pickFemaleVoice(
  voices: SpeechSynthesisVoice[],
  langTag: string,
): { voice: SpeechSynthesisVoice | null; confirmedFemale: boolean } {
  if (!voices.length) return { voice: null, confirmedFemale: false };

  const targetLower = langTag.toLowerCase();
  const baseLang = targetLower.split('-')[0];
  const exactLang = voices.filter((v) => v.lang.toLowerCase() === targetLower);
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(baseLang));
  const pool = exactLang.length > 0 ? exactLang : sameLang;

  if (pool.length === 0) return { voice: null, confirmedFemale: false };

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name || '';
    const female = isFemaleVoiceName(name);
    const male = isMaleVoiceName(name);
    const isExact = v.lang.toLowerCase() === targetLower;
    const isGoogleUs = /google us english/i.test(name);
    const isNatural = /natural|neural|online|enhanced|premium/i.test(name);

    let score = 0;
    if (female && !male) score += 100;
    else if (isGoogleUs && baseLang === 'en' && !male) score += 85;
    else if (!male) score += 20;
    else score -= 100;

    if (isExact) score += 15;
    if (isNatural) score += 10;
    return score;
  };

  const ranked = [...sameLang].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  const best = ranked[0];
  const bestScore = scoreVoice(best);
  if (bestScore < 0) return { voice: null, confirmedFemale: false };

  const confirmedFemale =
    (isFemaleVoiceName(best.name) && !isMaleVoiceName(best.name)) ||
    (/google us english/i.test(best.name) && baseLang === 'en');

  return { voice: best, confirmedFemale };
}

export function InterviewRoomPage({
  interviewId,
  onNavigate,
}: {
  interviewId: string;
  onNavigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const { publicSettings, aiSettings } = useSettings();

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [answerText, setAnswerText] = useState('');
  const [usedVoiceForCurrent, setUsedVoiceForCurrent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);

  // Voice states
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [micPermissionMsg, setMicPermissionMsg] = useState('');
  const [pendingEval, setPendingEval] = useState<{
    turnNumber: number;
    scoreOverall: number;
    scores: AnswerScores;
    feedback: string;
    exampleAnswer: string;
  } | null>(null);

  // Camera self-view (strictly local in browser)
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Live elapsed timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastSpokenQuestionRef = useRef<string>('');

  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }, []);

  const handleToggleCamera = async () => {
    setCameraError('');
    if (cameraOn) {
      stopCamera();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera preview is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      cameraStreamRef.current = stream;
      setCameraOn(true);
    } catch {
      setCameraError('Camera permission was denied. You can continue the interview without camera preview.');
    }
  };

  useEffect(() => {
    if (cameraOn && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current;
    }
  }, [cameraOn]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!session || session.status !== 'in_progress') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [session?.id, session?.status]);

  const formattedTimer = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(elapsedSeconds % 60).padStart(2, '0')}`;

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition,
    );
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speakPendingRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => {
      try {
        voicesRef.current = window.speechSynthesis.getVoices() || [];
      } catch {
        voicesRef.current = [];
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [ttsSupported]);

  const stopSpeaking = useCallback(() => {
    if (speakPendingRef.current) {
      speakPendingRef.current();
      speakPendingRef.current = null;
    }
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [ttsSupported]);

  const speakQuestion = useCallback(
    (text: string) => {
      if (!ttsSupported || voiceMuted || !text.trim()) return;
      if (speakPendingRef.current) {
        speakPendingRef.current();
        speakPendingRef.current = null;
      }

      const targetLang = LANG_BCP47[session?.language || 'English'] || 'en-US';

      const performSpeak = (voices: SpeechSynthesisVoice[]) => {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          const { voice, confirmedFemale } = pickFemaleVoice(voices, targetLang);
          if (voice) {
            utterance.voice = voice;
            utterance.lang = voice.lang || targetLang;
          } else {
            utterance.lang = targetLang;
          }
          utterance.rate = 0.98;
          utterance.pitch = confirmedFemale ? 1.02 : 1.12;
          utterance.onstart = () => setIsSpeaking(true);
          utterance.onend = () => setIsSpeaking(false);
          utterance.onerror = () => setIsSpeaking(false);
          window.speechSynthesis.speak(utterance);
        } catch {
          setIsSpeaking(false);
        }
      };

      const currentVoices = window.speechSynthesis.getVoices?.() || voicesRef.current;
      if (currentVoices.length > 0) {
        voicesRef.current = currentVoices;
        performSpeak(currentVoices);
        return;
      }

      // Wait briefly for async browser voice loading before speaking
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
        speakPendingRef.current = null;
        const loaded = window.speechSynthesis.getVoices?.() || voicesRef.current;
        if (loaded.length > 0) voicesRef.current = loaded;
        performSpeak(loaded);
      };
      const onVoicesChanged = () => finish();
      const timer = window.setTimeout(finish, 600);
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
      speakPendingRef.current = () => {
        done = true;
        window.clearTimeout(timer);
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
      };
    },
    [ttsSupported, voiceMuted, session?.language],
  );

  // Load interview session and turns
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const sSnap = await getDoc(doc(db, 'interviews', interviewId));
        if (!sSnap.exists()) {
          if (active) setError('Interview session not found.');
          return;
        }
        const sData = { id: sSnap.id, ...(sSnap.data() as Omit<InterviewSession, 'id'>) };
        if (active) setSession(sData);

        const tSnap = await getDocs(
          query(collection(db, 'interviews', interviewId, 'turns'), orderBy('turnNumber', 'asc'), limit(40)),
        );
        const tList = tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InterviewTurn, 'id'>) }));
        if (active) setTurns(tList);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, `interviews/${interviewId}`);
        } catch {
          if (active) setError('Unable to load this interview session.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
      stopSpeaking();
      recognitionRef.current?.stop();
    };
  }, [interviewId, stopSpeaking]);

  const currentTurn = turns.length > 0 ? turns[turns.length - 1] : null;
  const activeUnansweredTurn = currentTurn && !currentTurn.answer ? currentTurn : null;

  // Auto-speak each new question once if unmuted
  useEffect(() => {
    if (
      activeUnansweredTurn &&
      activeUnansweredTurn.question !== lastSpokenQuestionRef.current &&
      !voiceMuted
    ) {
      lastSpokenQuestionRef.current = activeUnansweredTurn.question;
      speakQuestion(activeUnansweredTurn.question);
    }
  }, [activeUnansweredTurn, voiceMuted, speakQuestion]);

  const handleToggleRecording = async () => {
    setMicPermissionMsg('');
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    if (!speechSupported) {
      setMicPermissionMsg('Speech-to-text is not supported in this browser. Please type your response below.');
      return;
    }

    stopSpeaking();

    // Explicitly request microphone permission first
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      setMicPermissionMsg('Microphone permission was denied. You can enable it in your browser settings or type your answer.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) return;

    const recognition = new RecognitionCtor();
    recognition.lang = LANG_BCP47[session?.language || 'English'] || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;

    let finalChunk = '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += `${res[0].transcript} `;
        } else {
          interim += res[0].transcript;
        }
      }
      if (finalChunk || interim) {
        setUsedVoiceForCurrent(true);
        setAnswerText((prev) => {
          const base = prev.replace(/\[listening\.\.\.\].*$/i, '').trim();
          const merged = `${base} ${finalChunk}`.trim();
          return interim ? `${merged} ${interim}`.trim() : merged;
        });
        finalChunk = '';
      }
    };
    recognition.onerror = (event) => {
      setIsRecording(false);
      setMicPermissionMsg(`Voice capture stopped (${event.error}). You can resume recording or type your answer.`);
    };
    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    setIsRecording(true);
    recognition.start();
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeUnansweredTurn || !user) return;
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }
    stopSpeaking();

    const cleanAnswer = answerText.trim();
    if (cleanAnswer.length < 3) {
      setError('Please provide a response before submitting.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const priorHistory = turns
        .filter((t) => t.id !== activeUnansweredTurn.id && t.answer)
        .map((t) => ({ question: t.question, answer: t.answer || '' }));

      const evaluation = await postJson<{
        scores: AnswerScores;
        scoreOverall: number;
        feedback: string;
        exampleAnswer: string;
        nextQuestion: string;
        nextCategory: string;
      }>('/api/interview/respond', {
        jobTitle: session.jobTitle,
        industry: session.industry,
        experienceLevel: session.experienceLevel,
        interviewType: session.interviewType,
        difficulty: session.difficulty,
        language: session.language,
        inputMode: usedVoiceForCurrent ? 'voice' : 'text',
        turnNumber: activeUnansweredTurn.turnNumber,
        targetQuestionCount: session.targetQuestionCount,
        currentQuestion: activeUnansweredTurn.question,
        candidateAnswer: cleanAnswer.slice(0, 8000),
        history: priorHistory,
        cvContextSummary: session.cvContextSummary || undefined,
        customInstructions: aiSettings.systemInstructions,
        modelName: aiSettings.modelName,
      });

      // Update current turn with answer & structured evaluation
      await updateDoc(doc(db, 'interviews', session.id, 'turns', activeUnansweredTurn.id), {
        answer: cleanAnswer.slice(0, 8000),
        inputMode: usedVoiceForCurrent ? 'voice' : 'text',
        scoreOverall: evaluation.scoreOverall,
        scores: evaluation.scores,
        feedback: evaluation.feedback.slice(0, 3000),
        exampleAnswer: evaluation.exampleAnswer.slice(0, 3000),
      });

      const updatedCurrent: InterviewTurn = {
        ...activeUnansweredTurn,
        answer: cleanAnswer,
        inputMode: usedVoiceForCurrent ? 'voice' : 'text',
        scoreOverall: evaluation.scoreOverall,
        scores: evaluation.scores,
        feedback: evaluation.feedback,
        exampleAnswer: evaluation.exampleAnswer,
      };

      setPendingEval({
        turnNumber: activeUnansweredTurn.turnNumber,
        scoreOverall: evaluation.scoreOverall,
        scores: evaluation.scores,
        feedback: evaluation.feedback,
        exampleAnswer: evaluation.exampleAnswer,
      });

      const nextTurns = turns.map((t) => (t.id === updatedCurrent.id ? updatedCurrent : t));

      if (
        activeUnansweredTurn.turnNumber < session.targetQuestionCount &&
        evaluation.nextQuestion?.trim()
      ) {
        const nextNum = activeUnansweredTurn.turnNumber + 1;
        const nextRef = await addDoc(collection(db, 'interviews', session.id, 'turns'), {
          turnNumber: nextNum,
          userId: user.uid,
          question: evaluation.nextQuestion.slice(0, 2000),
          questionCategory: (evaluation.nextCategory || session.interviewType).slice(0, 80),
          inputMode: 'text',
          createdAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'interviews', session.id), {
          questionCount: nextNum,
          updatedAt: serverTimestamp(),
        });

        nextTurns.push({
          id: nextRef.id,
          turnNumber: nextNum,
          userId: user.uid,
          question: evaluation.nextQuestion,
          questionCategory: evaluation.nextCategory || session.interviewType,
          inputMode: 'text',
        });
        setSession((prev) => (prev ? { ...prev, questionCount: nextNum } : prev));
      }

      setTurns(nextTurns);
      setAnswerText('');
      setUsedVoiceForCurrent(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate your answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishAndReport = async () => {
    if (!session || !user) return;
    const answeredTurns = turns.filter((t) => t.answer && t.answer.trim().length > 0);
    if (!answeredTurns.length) {
      setError('Answer at least one question before generating a final report.');
      return;
    }

    stopSpeaking();
    stopCamera();
    setFinishing(true);
    setError('');
    try {
      const reportData = await postJson<{
        overallScore: number;
        technicalKnowledge: number;
        communication: number;
        confidenceRating?: number;
        problemSolving: number;
        answerQuality: number;
        roleSuitability: number;
        grammarFeedback?: string;
        languageNotes?: string;
        summary: string;
        strengths: string[];
        weaknesses: string[];
        questionsToImprove: string[];
        recommendations: string[];
        suggestedPracticeQuestions?: string[];
        scoreDisclaimer?: string;
      }>('/api/interview/report', {
        jobTitle: session.jobTitle,
        industry: session.industry,
        experienceLevel: session.experienceLevel,
        interviewType: session.interviewType,
        difficulty: session.difficulty,
        language: session.language,
        turns: answeredTurns.map((t) => ({
          turnNumber: t.turnNumber,
          question: t.question,
          answer: t.answer || '',
          scoreOverall: t.scoreOverall,
          feedback: t.feedback,
        })),
        modelName: aiSettings.modelName,
      });

      const reportPayload: Record<string, unknown> = {
        interviewId: session.id,
        userId: user.uid,
        jobTitle: session.jobTitle,
        industry: session.industry,
        interviewType: session.interviewType,
        experienceLevel: session.experienceLevel,
        overallScore: reportData.overallScore,
        technicalKnowledge: reportData.technicalKnowledge,
        communication: reportData.communication,
        problemSolving: reportData.problemSolving,
        answerQuality: reportData.answerQuality,
        roleSuitability: reportData.roleSuitability,
        summary: reportData.summary.slice(0, 3000),
        strengths: reportData.strengths,
        weaknesses: reportData.weaknesses,
        questionsToImprove: reportData.questionsToImprove,
        recommendations: reportData.recommendations,
        scoreDisclaimer: (reportData.scoreDisclaimer || SCORE_DISCLAIMER).slice(0, 600),
        createdAt: serverTimestamp(),
      };
      if (typeof reportData.confidenceRating === 'number') {
        reportPayload.confidenceRating = Math.max(0, Math.min(100, Math.round(reportData.confidenceRating)));
      }
      if (reportData.grammarFeedback) {
        reportPayload.grammarFeedback = String(reportData.grammarFeedback).slice(0, 2000);
      }
      if (reportData.languageNotes) {
        reportPayload.languageNotes = String(reportData.languageNotes).slice(0, 2000);
      }
      if (Array.isArray(reportData.suggestedPracticeQuestions)) {
        reportPayload.suggestedPracticeQuestions = reportData.suggestedPracticeQuestions.slice(0, 12);
      }

      const reportRef = await addDoc(collection(db, 'reports'), reportPayload);

      await updateDoc(doc(db, 'interviews', session.id), {
        status: 'completed',
        overallScore: reportData.overallScore,
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      onNavigate(`/reports/${reportRef.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate final report.');
    } finally {
      setFinishing(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading interview room...</span>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <p className="text-sm text-rose-700 dark:text-rose-300">{error || 'Session unavailable.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/start-interview')}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
        >
          Start a New Interview
        </button>
      </div>
    );
  }

  const answeredCount = turns.filter((t) => t.answer).length;
  const allComplete = !activeUnansweredTurn && answeredCount >= session.targetQuestionCount;
  const interviewerPhoto = publicSettings.interviewerAvatarUrl || DEFAULT_AVATAR;

  return (
    <div className="space-y-6">
      {/* Header strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {session.interviewType} · {session.industry} · {session.difficulty} · {session.language}
          </p>
          <h1 className="mt-1 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {session.jobTitle}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            {formattedTimer}
          </span>
          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            {answeredCount}/{session.targetQuestionCount} answered
          </span>
          {session.status === 'in_progress' && (
            <button
              type="button"
              disabled={finishing || submitting}
              onClick={() => {
                if (answeredCount > 0) {
                  void handleFinishAndReport();
                } else {
                  stopSpeaking();
                  stopCamera();
                  onNavigate('/results');
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {finishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>
                {finishing
                  ? 'Generating Report...'
                  : answeredCount > 0
                    ? 'End Interview & Report'
                    : 'End Interview'}
              </span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interviewer Avatar Stage */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              {(isSpeaking || isRecording) && (
                <div
                  className={`absolute -inset-2 rounded-2xl border-2 animate-voice-ring pointer-events-none ${
                    isRecording ? 'border-rose-500' : 'border-blue-600'
                  }`}
                />
              )}
              <div className="w-40 h-40 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <img
                  src={interviewerPhoto}
                  alt={publicSettings.interviewerName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>

            <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
              {publicSettings.interviewerName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {publicSettings.interviewerTitle || 'Interviewer'}
            </p>

            <p className="mt-3 text-xs font-medium text-slate-700 dark:text-slate-300">
              {isSpeaking
                ? 'Speaking question aloud...'
                : isRecording
                  ? 'Recording your voice response'
                  : submitting
                    ? 'Evaluating your answer...'
                    : 'Ready for your response'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Reference portrait with browser voice playback (static image, not live animated video)
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleCamera()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                cameraOn
                  ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-500'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cameraOn ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              <span>{cameraOn ? 'Camera off' : 'Camera on'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!voiceMuted) stopSpeaking();
                setVoiceMuted((m) => !m);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {voiceMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{voiceMuted ? 'Unmute voice' : 'Mute voice'}</span>
            </button>

            {activeUnansweredTurn && ttsSupported && !voiceMuted && (
              <button
                type="button"
                onClick={() => speakQuestion(activeUnansweredTurn.question)}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Replay
              </button>
            )}
          </div>

          {cameraError && (
            <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
              {cameraError}
            </p>
          )}

          {cameraOn && (
            <div className="space-y-1.5 pt-2">
              <div className="aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-700">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover -scale-x-100"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                Local preview only — video is never recorded or uploaded.
              </p>
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-3 border-t border-slate-200 dark:border-slate-800">
            {SCORE_DISCLAIMER}
          </p>
        </aside>

        {/* Right: Active Question, Voice/Text Response, and Evaluation Feedback */}
        <section className="lg:col-span-8 space-y-5">
          {session.status === 'completed' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Interview completed
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Overall score: <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{session.overallScore ?? '—'}/100</span>
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/history')}
                className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                View Report in History
              </button>
            </div>
          ) : allComplete ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                All planned questions answered
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Generate your full performance report with competency breakdowns, strengths, weaknesses, and a downloadable PDF.
              </p>
              <button
                type="button"
                disabled={finishing}
                onClick={() => void handleFinishAndReport()}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
              >
                {finishing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{finishing ? 'Generating Performance Report...' : 'Generate Final Performance Report'}</span>
              </button>
            </div>
          ) : (
            activeUnansweredTurn && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
                <div>
                  <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    Question {activeUnansweredTurn.turnNumber} of {session.targetQuestionCount} ·{' '}
                    {activeUnansweredTurn.questionCategory || session.interviewType}
                  </p>
                  <h2 className="mt-2 text-lg sm:text-xl font-medium leading-snug text-slate-900 dark:text-slate-100">
                    {activeUnansweredTurn.question}
                  </h2>
                </div>

                {micPermissionMsg && (
                  <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                    {micPermissionMsg}
                  </p>
                )}

                <form onSubmit={(e) => void handleSubmitAnswer(e)} className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Your answer {usedVoiceForCurrent ? '(voice transcript)' : '(text)'}
                      </label>
                      {isRecording && (
                        <span className="text-xs font-medium text-rose-700 dark:text-rose-400">
                          Recording active
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={6}
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="Type your response here, or click Start Voice Recording to dictate..."
                      className="w-full px-4 py-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40 leading-relaxed"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleRecording()}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        isRecording
                          ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700'
                          : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      <span>{isRecording ? 'Stop Recording' : 'Start Voice Recording'}</span>
                    </button>

                    <button
                      type="submit"
                      disabled={submitting || !answerText.trim()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>{submitting ? 'Evaluating...' : 'Submit Answer'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )
          )}

          {/* Latest evaluation card */}
          {pendingEval && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Feedback on Question {pendingEval.turnNumber}
                </h3>
                <span className="font-mono tabular-nums text-base font-semibold text-blue-700 dark:text-blue-400">
                  {pendingEval.scoreOverall}/10
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  ['Accuracy', pendingEval.scores.accuracy],
                  ['Relevance', pendingEval.scores.relevance],
                  ['Communication', pendingEval.scores.communication],
                  ['Technical', pendingEval.scores.technical],
                  ['Problem-Solving', pendingEval.scores.problemSolving],
                  ['Clarity', pendingEval.scores.clarity],
                  ['Practical', pendingEval.scores.practical],
                ].map(([label, val]) => (
                  <div key={String(label)} className="py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{label}</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">{val}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 text-sm">
                <p className="font-medium text-slate-900 dark:text-slate-100">Constructive feedback</p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{pendingEval.feedback}</p>
              </div>

              <div className="space-y-2 text-sm pt-3 border-t border-slate-200 dark:border-slate-800">
                <p className="font-medium text-slate-900 dark:text-slate-100">Example improved answer</p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{pendingEval.exampleAnswer}</p>
              </div>
            </div>
          )}

          {/* Transcript History */}
          {turns.filter((t) => t.answer).length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Session Transcript
              </h3>
              <div className="space-y-5">
                {turns
                  .filter((t) => t.answer)
                  .map((t) => (
                    <div key={t.id} className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 space-y-1.5 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Q{t.turnNumber} · {t.questionCategory || 'Question'} · {t.inputMode === 'voice' ? 'Voice transcript' : 'Text'}
                        </span>
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {t.scoreOverall ?? '—'}/10
                        </span>
                      </div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{t.question}</p>
                      <p className="text-slate-600 dark:text-slate-400">{t.answer}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
