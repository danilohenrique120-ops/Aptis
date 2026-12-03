'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Mic,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  X
} from 'lucide-react';
import {
  AssistChatMessage,
  AssistIncident,
  MediaAttachment
} from '../types';
import {
  blobToDataUrl,
  compressImageFile,
  formatDuration,
  formatTimeShort
} from '../assist-media';

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const QUICK_SCENARIOS = [
  {
    label: 'Vazamento de CIP nos bicos',
    text: 'Vazamento de CIP nos bicos da máquina de envase',
    equipment: 'Máquina de Envase / CIP'
  },
  {
    label: 'Queda de energia / caiu IHM',
    text: 'Queda de energia na área, caiu o sistema de IHM dos biorreatores',
    equipment: 'IHM / Sistema Elétrico'
  },
  {
    label: 'Temperatura acima (3000L)',
    text: 'Temperatura acima do padrão durante o cultivo na linha 3000L',
    equipment: 'Biorreator 3000L/5000L'
  },
  {
    label: 'Bloqueio LOTO / válvula alívio',
    text: 'Como fazer bloqueio LOTO seguro e aliviar pressão residual antes de intervir',
    equipment: 'Prensa Hidráulica / Estamparia'
  }
];

interface AssistChatPanelProps {
  messages: AssistChatMessage[];
  incidents: AssistIncident[];
  equipments: string[];
  selectedEquipment: string;
  onSelectEquipment: (eq: string) => void;
  operatorName: string;
  shiftLabel: string;
  onSendReport: (payload: {
    text: string;
    equipment: string;
    attachments: MediaAttachment[];
  }) => void;
  onMarkResolved: (messageId: string, knowledgeId: string) => void;
  onToggleStepCheck: (messageId: string, stepIndex: number) => void;
  onPromoteSolution: (messageId: string, matchIndex: number) => void;
  onOpenEscalateFromMessage: (message: AssistChatMessage) => void;
  onOpenTeachFromIncidentId?: (incidentId: string) => void;
  onOpenPhoto: (src: string) => void;
  onClearChat: () => void;
  knowledgeCount: number;
  tintedGlass?: boolean;
}

export function AssistChatPanel({
  messages,
  incidents,
  equipments,
  selectedEquipment,
  onSelectEquipment,
  operatorName,
  shiftLabel,
  onSendReport,
  onMarkResolved,
  onToggleStepCheck,
  onPromoteSolution,
  onOpenEscalateFromMessage,
  onOpenTeachFromIncidentId,
  onOpenPhoto,
  onClearChat,
  knowledgeCount,
  tintedGlass = false
}: AssistChatPanelProps) {
  const [text, setText] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<MediaAttachment[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [mediaError, setMediaError] = useState('');

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordSecondsRef = useRef(0);
  const transcriptRef = useRef('');

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setMediaError('');

    try {
      const created: MediaAttachment[] = [];
      for (const file of Array.from(files).slice(0, 3)) {
        const compressed = await compressImageFile(file);
        created.push({
          id: `att-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'photo',
          dataUrl: compressed,
          mimeType: 'image/jpeg',
          createdAt: new Date().toISOString()
        });
      }
      setPendingAttachments(prev => [...prev, ...created]);
    } catch {
      setMediaError('Não foi possível comprimir a foto. Tente novamente.');
    } finally {
      e.target.value = '';
    }
  };

  const startRecording = async () => {
    setMediaError('');
    setLiveTranscript('');
    transcriptRef.current = '';
    recordSecondsRef.current = 0;
    setRecordSeconds(0);

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError('Gravação de áudio não suportada neste navegador. Digite a falha ou envie foto.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = ev => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const chunks = audioChunksRef.current;
        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          try {
            const dataUrl = await blobToDataUrl(blob);
            const capturedTranscript = transcriptRef.current.trim();
            const audioAttachment: MediaAttachment = {
              id: `att-aud-${Date.now()}`,
              type: 'audio',
              dataUrl,
              mimeType: blob.type || 'audio/webm',
              durationSec: Math.max(1, recordSecondsRef.current),
              transcript: capturedTranscript || undefined,
              createdAt: new Date().toISOString()
            };
            setPendingAttachments(prev => [...prev, audioAttachment]);
            if (capturedTranscript) {
              setText(prev =>
                prev.trim() ? `${prev.trim()} ${capturedTranscript}` : capturedTranscript
              );
            }
          } catch {
            setMediaError('Erro ao salvar o áudio capturado.');
          }
        }
        setIsRecording(false);
        setLiveTranscript('');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);

      const SpeechRec =
        (
          window as unknown as {
            SpeechRecognition?: new () => SpeechRecognitionLike;
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
          }
        ).webkitSpeechRecognition;

      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.lang = 'pt-BR';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = event => {
            let combined = '';
            for (let i = 0; i < event.results.length; i++) {
              combined += event.results[i][0]?.transcript || '';
            }
            transcriptRef.current = combined.trim();
            setLiveTranscript(combined.trim());
          };
          rec.onerror = () => {};
          recognitionRef.current = rec;
          rec.start();
        } catch {
          // ignore
        }
      }
    } catch {
      setMediaError('Permissão de microfone negada. Libere o acesso para relatar por voz.');
    }
  };

  const stopRecording = (discard = false) => {
    if (discard) {
      audioChunksRef.current = [];
      transcriptRef.current = '';
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      setIsRecording(false);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isRecording) {
      stopRecording(false);
      return;
    }
    const trimmed = text.trim();
    if (!trimmed && pendingAttachments.length === 0) return;

    onSendReport({
      text: trimmed,
      equipment: selectedEquipment,
      attachments: pendingAttachments
    });
    setText('');
    setPendingAttachments([]);
    setMediaError('');
  };

  const shellClass = tintedGlass
    ? 'aptis-glass-dark border-white/10 text-white'
    : 'aptis-glass-light bg-white border-slate-200 text-slate-900 shadow-sm';

  return (
    <div className={`rounded-3xl border overflow-hidden flex flex-col min-h-[640px] ${shellClass}`}>
      {/* 1. Barra Superior de Equipamento Ativo + Status da Base */}
      <div
        className={`px-4 py-3 border-b space-y-2.5 ${
          tintedGlass ? 'border-white/10 bg-slate-950/40' : 'border-slate-200 bg-slate-50/80'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold">
              {operatorName} <span className="opacity-60">• {shiftLabel}</span>
            </span>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                tintedGlass
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  : 'bg-cyan-50 text-cyan-700 border-cyan-200'
              }`}
            >
              {knowledgeCount} guias ativos (Zero Alucinação)
            </span>
          </div>

          <button
            type="button"
            onClick={onClearChat}
            className="text-[11px] font-semibold text-slate-400 hover:text-cyan-400 inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Limpar conversa
          </button>
        </div>

        {/* Seletor rápido de equipamentos */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {equipments.map(eq => {
            const active = selectedEquipment === eq;
            return (
              <button
                key={eq}
                type="button"
                onClick={() => onSelectEquipment(eq)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-xs'
                    : tintedGlass
                      ? 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {eq}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Histórico de Mensagens e Cards de Solução Passo a Passo */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 max-h-[520px]">
        {/* Atalhos rápidos de simulação quando o chat está no início */}
        {messages.length <= 1 && (
          <div
            className={`p-3.5 rounded-2xl border space-y-2 ${
              tintedGlass
                ? 'aptis-glass-subcard border-white/10'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 block">
              Simular ocorrência rápida de turno:
            </span>
            <div className="flex flex-wrap gap-2">
              {QUICK_SCENARIOS.map(sc => (
                <button
                  key={sc.label}
                  type="button"
                  onClick={() => {
                    onSelectEquipment(sc.equipment);
                    onSendReport({
                      text: sc.text,
                      equipment: sc.equipment,
                      attachments: []
                    });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    tintedGlass
                      ? 'bg-white/5 hover:bg-cyan-500/20 text-slate-200 hover:text-cyan-200 border-white/15'
                      : 'bg-white hover:bg-blue-50 text-slate-700 border-slate-200'
                  }`}
                >
                  ⚡ {sc.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg => {
          if (msg.sender === 'operator') {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-xl rounded-2xl rounded-tr-sm px-4 py-3 bg-gradient-to-br from-blue-600 to-cyan-600 text-white space-y-2 shadow-md">
                  {msg.equipment && (
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-black/20 inline-block">
                      {msg.equipment}
                    </span>
                  )}
                  {msg.text && <p className="text-xs sm:text-sm leading-relaxed">{msg.text}</p>}

                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        {msg.attachments
                          .filter(a => a.type === 'photo')
                          .map(photo => (
                            <button
                              key={photo.id}
                              type="button"
                              onClick={() => onOpenPhoto(photo.dataUrl)}
                              className="rounded-xl overflow-hidden border border-white/30 cursor-pointer"
                            >
                              <img
                                src={photo.dataUrl}
                                alt="Foto relatada"
                                className="w-24 h-20 object-cover"
                              />
                            </button>
                          ))}
                      </div>
                      {msg.attachments
                        .filter(a => a.type === 'audio')
                        .map(aud => (
                          <div key={aud.id} className="bg-black/20 rounded-xl p-2 space-y-1">
                            <span className="text-[10px] flex items-center gap-1">
                              <Volume2 className="w-3 h-3" /> Áudio ({formatDuration(aud.durationSec || 1)})
                            </span>
                            <audio controls src={aud.dataUrl} className="w-56 h-8" />
                          </div>
                        ))}
                    </div>
                  )}

                  <div className="text-[10px] opacity-75 text-right font-mono">
                    {formatTimeShort(msg.timestamp)}
                  </div>
                </div>
              </div>
            );
          }

          if (msg.kind === 'bot_solution' && msg.matches && msg.matches.length > 0) {
            const primary = msg.matches[0];
            const entry = primary.entry;
            const checked = msg.checkedSteps || [];
            const alternatives = msg.matches.slice(1);

            return (
              <div key={msg.id} className="flex justify-start">
                <div
                  className={`max-w-2xl w-full rounded-3xl rounded-tl-sm p-4 sm:p-5 border space-y-3.5 ${
                    tintedGlass
                      ? 'aptis-glass-subcard border-emerald-500/35 text-white'
                      : 'bg-emerald-50/40 border-emerald-200 text-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-mono font-bold text-xs">
                        {entry.code}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {entry.sectorName} • ~{entry.estimatedMinutes} min
                      </span>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400">
                      Aderência {primary.score}%
                    </span>
                  </div>

                  <h4 className="text-sm sm:text-base font-black leading-snug">{entry.title}</h4>

                  {entry.safetyNote && (
                    <div
                      className={`p-3 rounded-2xl border flex items-start gap-2.5 text-xs ${
                        tintedGlass
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="uppercase text-[10px] tracking-wider block">
                          Alerta Obrigatório de Segurança
                        </strong>
                        <span>{entry.safetyNote}</span>
                      </div>
                    </div>
                  )}

                  {/* Checklist interativo de passos */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Passo a Passo Homologado (Toque para marcar cada etapa concluída):
                    </span>
                    {entry.steps.map((step, idx) => {
                      const isDone = checked.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onToggleStepCheck(msg.id, idx)}
                          className={`w-full text-left p-3 rounded-xl border flex items-start gap-3 transition cursor-pointer ${
                            isDone
                              ? tintedGlass
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                              : tintedGlass
                                ? 'bg-slate-950/60 border-white/10 hover:border-white/25'
                                : 'bg-white border-slate-200 hover:border-blue-300'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                              isDone
                                ? 'bg-emerald-500 text-white'
                                : tintedGlass
                                  ? 'bg-white/10 text-slate-300'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isDone ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                          </span>
                          <span className={`text-xs leading-relaxed ${isDone ? 'line-through opacity-80' : ''}`}>
                            {step}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Outras soluções próximas caso existam */}
                  {alternatives.length > 0 && (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Outros procedimentos relacionados:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {alternatives.map((alt, i) => (
                          <button
                            key={alt.entry.id}
                            type="button"
                            onClick={() => onPromoteSolution(msg.id, i + 1)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                              tintedGlass
                                ? 'bg-white/5 border-white/10 text-cyan-300 hover:bg-white/10'
                                : 'bg-white border-slate-200 text-blue-700 hover:bg-blue-50'
                            }`}
                          >
                            {alt.entry.code} — {alt.entry.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rodapé de confirmação ou escalonamento */}
                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    {msg.resolvedViaBot ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        Ocorrência resolvida na linha
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMarkResolved(msg.id, entry.id)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolveu na Linha
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenEscalateFromMessage(msg)}
                      className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/35 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Não resolveu • Escalonar ao Gestor
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          if (msg.kind === 'bot_pending') {
            const linkedInc = msg.incidentId
              ? incidents.find(i => i.id === msg.incidentId)
              : undefined;

            return (
              <div key={msg.id} className="flex justify-start">
                <div
                  className={`max-w-xl rounded-3xl rounded-tl-sm p-4 border space-y-3 ${
                    tintedGlass
                      ? 'bg-amber-500/10 border-amber-500/35 text-white'
                      : 'bg-amber-50 border-amber-200 text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Nova Ocorrência Registrada ({msg.incidentId})</span>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">{msg.text}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenEscalateFromMessage(msg)}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Escalonar via WhatsApp / E-mail
                    </button>

                    {onOpenTeachFromIncidentId && msg.incidentId && linkedInc?.status !== 'learned' && (
                      <button
                        type="button"
                        onClick={() => onOpenTeachFromIncidentId(msg.incidentId!)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Ensinar Solução Agora
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex justify-start">
              <div
                className={`max-w-xl rounded-2xl rounded-tl-sm px-4 py-3 border text-xs leading-relaxed ${
                  tintedGlass
                    ? 'aptis-glass-subcard border-white/10 text-slate-200'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}
        <div ref={listEndRef} />
      </div>

      {/* 3. Barra de Captura Multimodal (Texto + Áudio c/ Transcrição + Câmera/Foto) */}
      <div
        className={`p-3.5 border-t space-y-2.5 ${
          tintedGlass ? 'border-white/10 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
        }`}
      >
        {mediaError && (
          <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2 flex items-center justify-between">
            <span>{mediaError}</span>
            <button onClick={() => setMediaError('')} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isRecording && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-rose-300 font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <span>Gravando áudio ({formatDuration(recordSeconds)})</span>
              {liveTranscript && (
                <span className="font-normal italic text-slate-200 truncate max-w-md">
                  &quot;{liveTranscript}&quot;
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stopRecording(true)}
                className="px-2.5 py-1 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                Concluir Áudio
              </button>
            </div>
          </div>
        )}

        {pendingAttachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {pendingAttachments.map(att => (
              <div
                key={att.id}
                className="relative rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-1.5 flex items-center gap-2 text-xs"
              >
                {att.type === 'photo' ? (
                  <img src={att.dataUrl} alt="Preview" className="w-12 h-10 object-cover rounded-lg" />
                ) : (
                  <span className="px-2 py-1 font-mono text-[11px] text-cyan-300 flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5" />
                    Áudio {formatDuration(att.durationSec || 1)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setPendingAttachments(prev => prev.filter(item => item.id !== att.id))
                  }
                  className="p-1 rounded-full bg-slate-900/80 text-white hover:bg-rose-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoFiles}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handlePhotoFiles}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            title="Tirar foto da máquina / alarme"
            className={`p-2.5 rounded-xl border transition cursor-pointer shrink-0 ${
              tintedGlass
                ? 'aptis-glass-subcard border-white/10 text-slate-300 hover:text-cyan-300'
                : 'bg-white border-slate-200 text-slate-600 hover:text-blue-600'
            }`}
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            title="Anexar imagem da galeria"
            className={`p-2.5 rounded-xl border transition cursor-pointer shrink-0 hidden sm:inline-flex ${
              tintedGlass
                ? 'aptis-glass-subcard border-white/10 text-slate-300 hover:text-cyan-300'
                : 'bg-white border-slate-200 text-slate-600 hover:text-blue-600'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => (isRecording ? stopRecording(false) : startRecording())}
            title="Relatar falha por voz (Áudio + Transcrição)"
            className={`p-2.5 rounded-xl border transition cursor-pointer shrink-0 ${
              isRecording
                ? 'bg-rose-600 text-white border-rose-500'
                : tintedGlass
                  ? 'aptis-glass-subcard border-white/10 text-slate-300 hover:text-amber-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-amber-600'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={`Descreva o alarme, sintoma ou dúvida em ${selectedEquipment}...`}
            className={`flex-1 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 ${
              tintedGlass
                ? 'aptis-glass-input text-white placeholder-slate-400'
                : 'bg-white border border-slate-300 text-slate-900'
            }`}
          />

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-md"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Consultar</span>
          </button>
        </form>
      </div>
    </div>
  );
}
