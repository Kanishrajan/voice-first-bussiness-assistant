import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import {
  BrutalistButton,
  BrutalistPanel,
  SectionHeader,
  StatusNotice,
} from '../../components/ui/BrutalistUI';
import { useAuth } from '../../lib/auth/AuthContext';
import { apiFetch, formatINR } from '../../lib/api/client';
import type { LanguageCode } from '../../types/voicefirst';

type AssistantState =
  | 'ready'
  | 'listening'
  | 'processing'
  | 'responding'
  | 'waiting_confirmation'
  | 'error';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  interpretedAmountInr?: number | null;
  needsNumericConfirmation?: boolean;
}

interface ExtractedDraft {
  name: string;
  category: string;
  unit: string;
  materialsSummary: string;
  productionMethod: string;
  craftsmanshipNotes: string;
  batchQuantity: number;
  rawMaterialCost: number;
  labourCost: number;
  packagingCost: number;
  transportationCost: number;
  otherExpenses: number;
  suggestedSellingPrice: number;
  description: string;
}

const DEFAULT_WELCOME_TURN: ChatTurn = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Vanakkam! I am VoiceFirst. Tell me about your business or a product you make — you can speak in Tamil, English, Hindi, or mix languages. What product shall we work on today?',
};

const EMPTY_DRAFT: ExtractedDraft = {
  name: '',
  category: 'Handicraft',
  unit: 'piece',
  materialsSummary: '',
  productionMethod: '',
  craftsmanshipNotes: '',
  batchQuantity: 10,
  rawMaterialCost: 0,
  labourCost: 0,
  packagingCost: 0,
  transportationCost: 0,
  otherExpenses: 0,
  suggestedSellingPrice: 0,
  description: '',
};

const LANG_OPTIONS: Array<{ code: LanguageCode; label: string; bcp47: string }> = [
  { code: 'ta-en', label: 'Tamil + English (Tanglish)', bcp47: 'ta-IN' },
  { code: 'ta', label: 'Tamil (தமிழ்)', bcp47: 'ta-IN' },
  { code: 'en', label: 'English (India)', bcp47: 'en-IN' },
  { code: 'hi-en', label: 'Hindi + English (Hinglish)', bcp47: 'hi-IN' },
  { code: 'hi', label: 'Hindi (हिन्दी)', bcp47: 'hi-IN' },
  { code: 'te', label: 'Telugu (తెలుగు)', bcp47: 'te-IN' },
  { code: 'ml', label: 'Malayalam (മലയാളം)', bcp47: 'ml-IN' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)', bcp47: 'kn-IN' },
];

export function VoiceAssistantPage() {
  const { session, activeBusinessId, workspace, refreshWorkspace, health } = useAuth();
  const [state, setState] = useState<AssistantState>('ready');
  const [language, setLanguage] = useState<LanguageCode>('ta-en');
  const [workflowStep, setWorkflowStep] = useState<'business' | 'product' | 'cost' | 'intelligence' | 'confirm'>('business');
  const [consentGiven, setConsentGiven] = useState(true);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [turns, setTurns] = useState<ChatTurn[]>([DEFAULT_WELCOME_TURN]);
  const [hydratedConvId, setHydratedConvId] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [pendingAmount, setPendingAmount] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [lastAudioBase64, setLastAudioBase64] = useState<string | null>(null);
  const [waveformBars, setWaveformBars] = useState<number[]>(Array(20).fill(8));
  const [isPaused, setIsPaused] = useState(false);
  const [draft, setDraft] = useState<ExtractedDraft>(EMPTY_DRAFT);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    return () => {
      if (analyserRafRef.current) cancelAnimationFrame(analyserRafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioElRef.current?.pause();
    };
  }, []);

  // Hydrate latest active conversation from PostgreSQL workspace on load
  useEffect(() => {
    const latest = workspace?.conversations?.[0];
    if (!latest || hydratedConvId === latest.id || conversationId) return;

    setConversationId(latest.id);
    setHydratedConvId(latest.id);
    if (latest.language) setLanguage(latest.language as LanguageCode);
    if (
      latest.workflowStep &&
      ['business', 'product', 'cost', 'intelligence', 'confirm'].includes(latest.workflowStep)
    ) {
      setWorkflowStep(latest.workflowStep as typeof workflowStep);
    }
    if (latest.messages.length > 0) {
      const mappedTurns: ChatTurn[] = latest.messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          id: m.id,
          role: m.role as 'user' | 'assistant',
          content: m.content,
          needsNumericConfirmation: m.needsNumericConfirmation,
          interpretedAmountInr: m.interpretedAmountInr ? Number(m.interpretedAmountInr) : null,
        }));
      if (mappedTurns.length > 0) {
        setTurns(mappedTurns);
        const lastMsg = mappedTurns[mappedTurns.length - 1];
        if (lastMsg.role === 'assistant' && lastMsg.needsNumericConfirmation && lastMsg.interpretedAmountInr != null) {
          setPendingAmount(lastMsg.interpretedAmountInr);
          setState('waiting_confirmation');
        }
      }
    }
    if (latest.extractedDraft) {
      const ed = latest.extractedDraft as Partial<ExtractedDraft>;
      setDraft((prev) => ({
        ...prev,
        name: ed.name || prev.name,
        category: ed.category || prev.category,
        materialsSummary: ed.materialsSummary || prev.materialsSummary,
        productionMethod: ed.productionMethod || prev.productionMethod,
        craftsmanshipNotes: ed.craftsmanshipNotes || prev.craftsmanshipNotes,
        batchQuantity: ed.batchQuantity ?? prev.batchQuantity,
        rawMaterialCost: ed.rawMaterialCost ?? prev.rawMaterialCost,
        labourCost: ed.labourCost ?? prev.labourCost,
        packagingCost: ed.packagingCost ?? prev.packagingCost,
        transportationCost: ed.transportationCost ?? prev.transportationCost,
        otherExpenses: ed.otherExpenses ?? prev.otherExpenses,
        suggestedSellingPrice: ed.suggestedSellingPrice ?? prev.suggestedSellingPrice,
        description: ed.description || prev.description,
      }));
    }
  }, [workspace?.conversations, hydratedConvId, conversationId]);

  const startNewConversation = () => {
    stopSpeaking();
    setConversationId(undefined);
    setHydratedConvId('new');
    setWorkflowStep('business');
    setTurns([DEFAULT_WELCOME_TURN]);
    setPendingAmount(null);
    setDraft(EMPTY_DRAFT);
    setSaveFeedback(null);
    setErrorMsg(null);
    setTtsNotice(null);
    setLastAudioBase64(null);
    setState('ready');
  };

  const stopSpeaking = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (state === 'responding') setState('ready');
  };

  const playAudioReply = async (text: string) => {
    if (!session) return;
    setTtsNotice(null);
    try {
      const tts = await apiFetch<{ audioBase64: string | null }>('/api/assistant/tts', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({ text, language }),
      });
      if (tts.audioBase64) {
        setLastAudioBase64(tts.audioBase64);
        const audio = new Audio(`data:audio/wav;base64,${tts.audioBase64}`);
        audioElRef.current = audio;
        setState('responding');
        audio.onended = () => setState(pendingAmount ? 'waiting_confirmation' : 'ready');
        await audio.play();
        return;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server TTS unavailable';
      if ('speechSynthesis' in window) {
        setTtsNotice(`Using browser voice playback (${msg}).`);
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = LANG_OPTIONS.find((l) => l.code === language)?.bcp47 || 'en-IN';
        setState('responding');
        utter.onend = () => setState('ready');
        window.speechSynthesis.speak(utter);
      } else {
        setTtsNotice(`Audio playback unavailable: ${msg}`);
      }
    }
  };

  const submitTurn = async (messageText: string) => {
    const trimmed = messageText.trim();
    if (!trimmed) return;
    if (!consentGiven) {
      setErrorMsg('Please confirm voice/transcript processing consent before sending.');
      return;
    }
    if (!session || !activeBusinessId) {
      setState('error');
      setErrorMsg(
        'Sign in with a configured Supabase + PostgreSQL workspace to run server-side Gemini AI conversations and save transcripts.',
      );
      return;
    }

    stopSpeaking();
    setErrorMsg(null);
    setState('processing');
    const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: 'user', content: trimmed };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setTextInput('');
    setLiveTranscript('');

    try {
      const res = await apiFetch<{
        conversationId: string;
        reply: string;
        nextWorkflowStep: typeof workflowStep;
        needsNumericConfirmation: boolean;
        interpretedAmountInr: number | null;
        extractedProduct: Partial<ExtractedDraft>;
      }>('/api/assistant/turn', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          conversationId,
          message: trimmed,
          language,
          workflowStep,
          history: nextTurns.slice(-10).map((t) => ({ role: t.role, content: t.content })),
          voiceConsentGranted: consentGiven,
        }),
      });

      setConversationId(res.conversationId);
      setHydratedConvId(res.conversationId);
      setWorkflowStep(res.nextWorkflowStep);

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        needsNumericConfirmation: res.needsNumericConfirmation,
        interpretedAmountInr: res.interpretedAmountInr,
      };
      setTurns((prev) => [...prev, assistantTurn]);

      if (res.needsNumericConfirmation && res.interpretedAmountInr != null) {
        setPendingAmount(res.interpretedAmountInr);
        setState('waiting_confirmation');
      } else {
        setPendingAmount(null);
        setState('ready');
      }

      if (res.extractedProduct) {
        setDraft((prev) => ({
          ...prev,
          name: res.extractedProduct.name || prev.name,
          category: res.extractedProduct.category || prev.category,
          materialsSummary: res.extractedProduct.materialsSummary || prev.materialsSummary,
          productionMethod: res.extractedProduct.productionMethod || prev.productionMethod,
          craftsmanshipNotes: res.extractedProduct.craftsmanshipNotes || prev.craftsmanshipNotes,
          batchQuantity: res.extractedProduct.batchQuantity ?? prev.batchQuantity,
          rawMaterialCost: res.extractedProduct.rawMaterialCost ?? prev.rawMaterialCost,
          labourCost: res.extractedProduct.labourCost ?? prev.labourCost,
          packagingCost: res.extractedProduct.packagingCost ?? prev.packagingCost,
          transportationCost: res.extractedProduct.transportationCost ?? prev.transportationCost,
          otherExpenses: res.extractedProduct.otherExpenses ?? prev.otherExpenses,
          suggestedSellingPrice:
            res.extractedProduct.suggestedSellingPrice ?? prev.suggestedSellingPrice,
          description: res.extractedProduct.description || prev.description,
        }));
      }

      await playAudioReply(res.reply);
    } catch (err) {
      setState('error');
      setErrorMsg(err instanceof Error ? err.message : 'Assistant request failed');
    }
  };

  const startListening = async () => {
    if (!consentGiven) {
      setErrorMsg('Please accept voice processing consent first.');
      return;
    }
    stopSpeaking();
    setErrorMsg(null);
    setLiveTranscript('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateWaveform = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars = Array.from({ length: 20 }, (_, i) =>
          Math.max(6, Math.round((dataArray[i % dataArray.length] / 255) * 44)),
        );
        setWaveformBars(bars);
        analyserRafRef.current = requestAnimationFrame(updateWaveform);
      };
      updateWaveform();

      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => unknown })
          .webkitSpeechRecognition;

      if (SpeechRec) {
        const rec = new (SpeechRec as new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
          start: () => void;
          stop: () => void;
        })();
        rec.lang = LANG_OPTIONS.find((l) => l.code === language)?.bcp47 || 'ta-IN';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript + ' ';
          }
          setLiveTranscript(combined.trim());
        };
        rec.start();
        recognitionRef.current = rec;
      }

      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        if (analyserRafRef.current) cancelAnimationFrame(analyserRafRef.current);
        setWaveformBars(Array(20).fill(8));
        recognitionRef.current?.stop();
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0 && session) {
          setState('processing');
          const reader = new FileReader();
          reader.onloadend = async () => {
            const base64 = String(reader.result || '').split(',')[1] || '';
            try {
              const tRes = await apiFetch<{ transcript: string }>('/api/assistant/transcribe', {
                method: 'POST',
                accessToken: session.access_token,
                businessId: activeBusinessId,
                body: JSON.stringify({
                  base64Audio: base64,
                  mimeType: recorder.mimeType || 'audio/webm',
                  language,
                }),
              });
              const finalText = tRes.transcript || liveTranscript;
              if (finalText) {
                setLiveTranscript(finalText);
                setTextInput(finalText);
                await submitTurn(finalText);
              } else {
                setState('ready');
                setErrorMsg('Audio was unclear. Please speak again or type below.');
              }
            } catch (err) {
              setState('error');
              setErrorMsg(err instanceof Error ? err.message : 'Transcription failed');
            }
          };
          reader.readAsDataURL(blob);
        } else {
          setState('ready');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsPaused(false);
      setState('listening');
    } catch {
      setState('error');
      setErrorMsg(
        'Microphone permission denied or unavailable. Allow microphone access or use the keyboard input below.',
      );
    }
  };

  const stopListening = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const togglePause = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setIsPaused(true);
    } else if (rec.state === 'paused') {
      rec.resume();
      setIsPaused(false);
    }
  };

  const handleConfirmProductSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeBusinessId) {
      setErrorMsg('Sign in with a configured workspace to save products to PostgreSQL.');
      return;
    }
    const totalBatch =
      draft.rawMaterialCost +
      draft.labourCost +
      draft.packagingCost +
      draft.transportationCost +
      draft.otherExpenses;
    const unitCost = draft.batchQuantity > 0 ? Number((totalBatch / draft.batchQuantity).toFixed(2)) : 0;

    try {
      await apiFetch('/api/products', {
        method: 'POST',
        accessToken: session.access_token,
        businessId: activeBusinessId,
        body: JSON.stringify({
          name: draft.name,
          category: draft.category || 'Handicraft',
          unit: draft.unit || 'piece',
          description: draft.description,
          productionMethod: draft.productionMethod,
          craftsmanshipNotes: draft.craftsmanshipNotes,
          materialsSummary: draft.materialsSummary,
          unitCost,
          sellingPrice: draft.suggestedSellingPrice || Math.round(unitCost * 1.4),
          stockQuantity: draft.batchQuantity,
          minimumStockLevel: 5,
          status: 'active',
          createdViaVoice: true,
        }),
      });
      setSaveFeedback(`Saved "${draft.name}" to your business product catalogue.`);
      await refreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save product');
    }
  };

  const handleDeleteTranscript = async (id: string) => {
    if (!session || !activeBusinessId) return;
    try {
      await apiFetch(`/api/assistant/transcripts/${id}`, {
        method: 'DELETE',
        accessToken: session.access_token,
        businessId: activeBusinessId,
      });
      await refreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete transcript');
    }
  };

  const stateLabels: Record<AssistantState, string> = {
    ready: 'Ready',
    listening: isPaused ? 'Listening (Paused)' : 'Listening',
    processing: 'Processing with Gemini AI',
    responding: 'Responding aloud',
    waiting_confirmation: 'Waiting for your confirmation',
    error: 'Attention required',
  };

  const totalBatchCost =
    draft.rawMaterialCost +
    draft.labourCost +
    draft.packagingCost +
    draft.transportationCost +
    draft.otherExpenses;
  const computedUnitCost =
    draft.batchQuantity > 0 ? totalBatchCost / draft.batchQuantity : 0;

  return (
    <AppShell>
      <SectionHeader
        title="VoiceFirst AI Business Assistant"
        subtitle="Speak naturally in Tamil, English, Hindi, Telugu, Malayalam, or Kannada. One clear question at a time."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <BrutalistButton type="button" size="sm" variant="secondary" onClick={startNewConversation}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Session</span>
            </BrutalistButton>
            <select
              aria-label="Assistant language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="border-2 border-[#171717] bg-white px-3 py-2 text-xs font-bold"
            >
              {LANG_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {/* Privacy & Recording Consent */}
      <div className="border-2 border-[#171717] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="flex items-start gap-3 cursor-pointer text-xs text-[#40403C]">
          <input
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong>Voice Processing Consent:</strong> I consent to audio transcription and storing
            my conversation transcript in my business workspace. I can delete stored transcripts at
            any time.
          </span>
        </label>
        <span className="font-mono text-xs font-bold text-[#252A52] whitespace-nowrap shrink-0">
          Step: {workflowStep} · State: {stateLabels[state]}
        </span>
      </div>

      {health && !health.integrations.geminiAi && (
        <StatusNotice
          tone="warning"
          title="Gemini API key not configured."
          message="This feature requires API configuration (GEMINI_API_KEY) for live AI voice transcription, conversational replies, and audio synthesis."
        />
      )}
      {errorMsg && <StatusNotice tone="error" title="Assistant Notice" message={errorMsg} />}
      {ttsNotice && <StatusNotice tone="info" title="Voice Playback" message={ttsNotice} />}
      {saveFeedback && <StatusNotice tone="success" title="Product Saved" message={saveFeedback} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <BrutalistPanel className="bg-white flex flex-col items-center text-center gap-5">
            <button
              type="button"
              onClick={state === 'listening' ? stopListening : startListening}
              aria-label={state === 'listening' ? 'Stop microphone' : 'Start microphone'}
              className={`w-24 h-24 border-2 border-[#171717] flex items-center justify-center cursor-pointer transition-colors ${
                state === 'listening'
                  ? 'bg-[#B65C3B] text-white'
                  : 'bg-[#171717] text-white hover:bg-[#252A52]'
              }`}
              style={{ boxShadow: '4px 4px 0 #171717' }}
            >
              {state === 'listening' ? <Square className="w-8 h-8" /> : <Mic className="w-9 h-9" />}
            </button>

            <div>
              <p className="font-display text-lg font-extrabold">{stateLabels[state]}</p>
              <p className="text-xs text-[#4A4A45] mt-1">
                {state === 'listening'
                  ? 'Speak now, then click Stop to transcribe and send.'
                  : 'Tap microphone to speak, or type below.'}
              </p>
            </div>

            <div className="flex items-end justify-center gap-1 h-12 w-full max-w-xs" aria-hidden="true">
              {waveformBars.map((h, i) => (
                <div
                  key={i}
                  className="w-2 bg-[#252A52] transition-all duration-75"
                  style={{ height: `${h}px` }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {state === 'listening' && (
                <BrutalistButton size="sm" variant="secondary" onClick={togglePause}>
                  {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </BrutalistButton>
              )}
              {state === 'responding' && (
                <BrutalistButton size="sm" variant="danger" onClick={stopSpeaking}>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Stop / Interrupt</span>
                </BrutalistButton>
              )}
              {lastAudioBase64 && (
                <BrutalistButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const a = new Audio(`data:audio/wav;base64,${lastAudioBase64}`);
                    audioElRef.current = a;
                    void a.play();
                  }}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Replay Response</span>
                </BrutalistButton>
              )}
            </div>

            {liveTranscript && (
              <div className="w-full text-left border-2 border-[#171717] bg-[#F8F7F2] p-3">
                <p className="text-xs font-bold text-[#4A4A45] mb-1">Live Transcript (editable below)</p>
                <p className="text-sm font-medium">{liveTranscript}</p>
              </div>
            )}
          </BrutalistPanel>

          {pendingAmount !== null && (
            <StatusNotice
              tone="warning"
              title={`Confirm Interpreted Amount: ${formatINR(pendingAmount)}`}
              message="VoiceFirst never assumes an uncertain rupee amount. Confirm if this number matches what you stated."
              action={
                <div className="flex gap-2">
                  <BrutalistButton
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      const amt = pendingAmount;
                      setPendingAmount(null);
                      void submitTurn(`Yes, confirmed: ₹${amt}`);
                    }}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm {formatINR(pendingAmount)}</span>
                  </BrutalistButton>
                </div>
              }
            />
          )}

          <BrutalistPanel className="space-y-4">
            <h2 className="text-base font-bold">Conversation History</h2>
            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {turns.map((t) => (
                <div
                  key={t.id}
                  className={`p-3 border-2 border-[#171717] text-sm ${
                    t.role === 'user' ? 'bg-[#EEECE5] ml-6' : 'bg-white mr-6'
                  }`}
                >
                  <p className="text-xs font-bold text-[#4A4A45] mb-1">
                    {t.role === 'user' ? 'You' : 'VoiceFirst Assistant'}
                  </p>
                  <p className="leading-relaxed whitespace-pre-wrap">{t.content}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitTurn(textInput);
              }}
              className="flex gap-2 pt-2 border-t border-[#171717]/15"
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder='Type or edit transcript (e.g. "இந்த பொருளுக்கு 250 ரூபாய் செலவாகுது")'
                className="flex-1 border-2 border-[#171717] bg-white px-3 py-2.5 text-sm"
              />
              <BrutalistButton type="submit" disabled={state === 'processing'}>
                <Send className="w-4 h-4" />
                <span>Send</span>
              </BrutalistButton>
            </form>
          </BrutalistPanel>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <BrutalistPanel>
            <h2 className="text-lg font-bold text-[#171717]">Review &amp; Confirm Extracted Product</h2>
            <p className="text-xs text-[#4A4A45] mt-1 mb-4">
              Verify every extracted detail and rupee figure before saving to your catalogue.
            </p>

            <form onSubmit={handleConfirmProductSave} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="e.g. Brass Oil Lamp"
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold mb-1">Category</label>
                  <input
                    type="text"
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Batch Units</label>
                  <input
                    type="number"
                    min={1}
                    value={draft.batchQuantity}
                    onChange={(e) => setDraft({ ...draft, batchQuantity: Number(e.target.value) || 1 })}
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Unit</label>
                  <input
                    type="text"
                    value={draft.unit}
                    onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Materials Used</label>
                <input
                  type="text"
                  value={draft.materialsSummary}
                  onChange={(e) => setDraft({ ...draft, materialsSummary: e.target.value })}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Raw Materials (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={draft.rawMaterialCost}
                    onChange={(e) => setDraft({ ...draft, rawMaterialCost: Number(e.target.value) || 0 })}
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Labour (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={draft.labourCost}
                    onChange={(e) => setDraft({ ...draft, labourCost: Number(e.target.value) || 0 })}
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Packaging (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={draft.packagingCost}
                    onChange={(e) => setDraft({ ...draft, packagingCost: Number(e.target.value) || 0 })}
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Transport &amp; Other (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={draft.transportationCost + draft.otherExpenses}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        transportationCost: Number(e.target.value) || 0,
                        otherExpenses: 0,
                      })
                    }
                    className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="border-2 border-[#171717] bg-[#F8F7F2] p-3 flex items-center justify-between text-sm">
                <span className="font-semibold">Calculated Unit Cost:</span>
                <span className="font-mono tabular-nums font-bold text-[#252A52]">
                  {formatINR(computedUnitCost)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Confirmed Selling Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={draft.suggestedSellingPrice}
                  onChange={(e) =>
                    setDraft({ ...draft, suggestedSellingPrice: Number(e.target.value) || 0 })
                  }
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full border-2 border-[#171717] px-3 py-2 text-sm"
                />
              </div>

              <BrutalistButton type="submit" variant="primary" className="w-full">
                <Check className="w-4 h-4" />
                <span>Confirm &amp; Save Product</span>
              </BrutalistButton>
            </form>
          </BrutalistPanel>

          {(workspace?.voiceTranscripts?.length ?? 0) > 0 && (
            <BrutalistPanel>
              <h3 className="text-sm font-bold mb-2">Stored Voice Transcripts</h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {workspace!.voiceTranscripts!.map((vt) => (
                  <div
                    key={vt.id}
                    className="flex items-start justify-between gap-2 text-xs border-t border-[#171717]/15 pt-2"
                  >
                    <p className="text-[#40403C]">{vt.rawTranscript}</p>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTranscript(vt.id)}
                      aria-label="Delete transcript"
                      className="text-[#991B1B] p-1 hover:bg-[#FEE2E2] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </BrutalistPanel>
          )}
        </div>
      </div>
    </AppShell>
  );
}
