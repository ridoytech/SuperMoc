'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Clock, Mic, MicOff, RotateCcw, Square } from 'lucide-react';
import { fmtTime } from '@/lib/api';
import { countWords } from '@/lib/blankUtils';

interface SpeakingRunnerProps {
  partIdx: number;
  partData: any;
  answers: Record<string, any>;
  onChangeText: (key: 'part1' | 'part2' | 'part3', text: string) => void;
  mobilePane?: 'left' | 'right';
}

export default function SpeakingRunner({
  partIdx,
  partData,
  answers,
  onChangeText,
  mobilePane = 'left',
}: SpeakingRunnerProps) {
  const answerKey: 'part1' | 'part2' | 'part3' =
    partIdx === 0 ? 'part1' : partIdx === 1 ? 'part2' : 'part3';
  const currentText = String(answers[answerKey] || '');

  // Part 2 local cue card timers
  const [cuePhase, setCuePhase] = useState<'idle' | 'prep' | 'speak'>('idle');
  const [cueSec, setCueSec] = useState(60);

  // Optional audio recorder + speech-to-text per part
  const [recording, setRecording] = useState(false);
  const [recUrls, setRecUrls] = useState<Record<string, string>>({});
  const [micNote, setMicNote] = useState('');
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const speechRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);
  const latestTextRef = useRef(currentText);
  latestTextRef.current = currentText;

  useEffect(() => {
    setCuePhase('idle');
    setCueSec(partIdx === 1 ? partData?.prepSec || 60 : 60);
  }, [partIdx, partData?.prepSec]);

  useEffect(() => {
    if (cuePhase === 'idle') return;
    const t = setInterval(() => {
      setCueSec((prev) => {
        if (prev <= 1) {
          if (cuePhase === 'prep') {
            setCuePhase('speak');
            return partData?.speakSec || 120;
          }
          setCuePhase('idle');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [cuePhase, partData?.speakSec]);

  async function toggleMicCapture() {
    setMicNote('');
    if (recording) {
      mediaRecRef.current?.stop();
      try {
        speechRef.current?.stop();
      } catch {}
      setRecording(false);
      return;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setMicNote('Microphone recording is unavailable in this browser; type your spoken transcript below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecUrls((prev) => ({ ...prev, [answerKey]: url }));
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecording(true);

      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = 'en-US';
        rec.onresult = (ev: any) => {
          let added = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            if (ev.results[i].isFinal) added += ev.results[i][0].transcript + ' ';
          }
          if (added.trim()) {
            const base = latestTextRef.current;
            const sep = base.trim() ? ' ' : '';
            const next = base + sep + added.trim();
            latestTextRef.current = next;
            onChangeText(answerKey, next);
          }
        };
        rec.onerror = (ev: any) => {
          if (ev?.error === 'network') {
            setMicNote('Audio recorded, but browser speech-to-text is blocked (common in Brave/offline); type your transcript below.');
          } else if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
            setMicNote('Microphone access blocked; type your spoken transcript below.');
          }
        };
        rec.start();
        speechRef.current = rec;
      }
    } catch {
      setMicNote('Microphone permission denied; type your spoken transcript or notes below.');
      setRecording(false);
    }
  }

  return (
    <div className="exam-split">
      {/* Left: Examiner Prompts / Part 2 Cue Card */}
      <div className={`pane ${mobilePane === 'right' ? 'mobile-hidden-pane' : ''}`}>
        <div className="pane-hd">
          <strong style={{ fontWeight: 500 }}>{partData?.title || `Speaking Part ${partIdx + 1}`}</strong>
          <span className="badge neutral mono tnum">
            {partIdx === 1 ? '1m prep · 2m speak' : `${partData?.recommendedMin || 5} mins`}
          </span>
        </div>

        {partData?.instruction && <div className="q-instr">{partData.instruction}</div>}

        {partIdx === 0 && (
          <div style={{ display: 'grid', gap: 14 }}>
            {(Array.isArray(partData?.topics) ? partData.topics : [{ heading: 'Interview Questions', questions: partData?.questions || [] }]).map(
              (top: any, ti: number) => (
                <div key={ti} className="cue-card">
                  {top.heading && <div style={{ fontWeight: 500, marginBottom: 8 }}>{top.heading}</div>}
                  <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
                    {(top.questions || []).map((q: string, qi: number) => (
                      <li key={qi} style={{ fontSize: 15, lineHeight: 1.6 }}>
                        {q}
                      </li>
                    ))}
                  </ol>
                </div>
              ),
            )}
          </div>
        )}

        {partIdx === 1 && (
          <div>
            <div className="cue-card" style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 4 }}>Candidate Task Card</div>
              <h3 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 500, lineHeight: 1.35 }}>
                {partData?.cueCard?.topic || 'Describe a memorable experience.'}
              </h3>
              <div style={{ fontSize: 13.5, color: 'var(--fg-2)', marginBottom: 6 }}>You should say:</div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
                {(partData?.cueCard?.bullets || []).map((b: string, bi: number) => (
                  <li key={bi} style={{ fontSize: 14.5 }}>
                    {b}
                  </li>
                ))}
              </ul>
            </div>

            {/* Part 2 Cue Timer Controls */}
            <div
              className="card-subtle"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={16} strokeWidth={1.6} style={{ color: 'var(--ad)' }} />
                <span className="mono tnum" style={{ fontSize: 18, fontWeight: 500 }}>
                  {fmtTime(cueSec)}
                </span>
                <span style={{ fontSize: 13, color: 'var(--mut)' }}>
                  {cuePhase === 'prep' ? 'Preparation countdown' : cuePhase === 'speak' ? 'Speaking timer' : 'Cue timer ready'}
                </span>
              </div>
              <div className="btn-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => {
                    setCueSec(partData?.prepSec || 60);
                    setCuePhase('prep');
                  }}
                >
                  Start 1m Prep
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setCueSec(partData?.speakSec || 120);
                    setCuePhase('speak');
                  }}
                >
                  Start 2m Talk
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setCuePhase('idle');
                    setCueSec(partData?.prepSec || 60);
                  }}
                  title="Reset cue timer"
                >
                  <RotateCcw size={13} strokeWidth={1.6} />
                </button>
              </div>
            </div>
          </div>
        )}

        {partIdx === 2 && (
          <div style={{ display: 'grid', gap: 14 }}>
            {Array.isArray(partData?.topics) && partData.topics.length > 0 ? (
              partData.topics.map((top: any, ti: number) => (
                <div key={ti} className="cue-card">
                  {top.heading && <div style={{ fontWeight: 500, marginBottom: 8 }}>{top.heading}</div>}
                  <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 10 }}>
                    {(top.questions || []).map((q: string, qi: number) => (
                      <li key={qi} style={{ fontSize: 15, lineHeight: 1.6 }}>
                        {q}
                      </li>
                    ))}
                  </ol>
                </div>
              ))
            ) : (
              <div className="cue-card">
                <div style={{ fontWeight: 500, marginBottom: 8 }}>Discussion Questions</div>
                <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 10 }}>
                  {(partData?.questions || []).map((q: string, qi: number) => (
                    <li key={qi} style={{ fontSize: 15, lineHeight: 1.6 }}>
                      {q}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Mic Capture + Spoken Transcript / Preparation Notes */}
      <div className={`pane ${mobilePane === 'left' ? 'mobile-hidden-pane' : ''}`}>
        <div className="pane-hd">
          <strong style={{ fontWeight: 500 }}>Spoken response / transcript (Part {partIdx + 1})</strong>
          <span className="badge neutral mono tnum">{countWords(currentText)} words</span>
        </div>

        <div className="btn-row" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className={`btn btn-sm ${recording ? 'btn-danger' : 'btn-soft'}`}
            onClick={toggleMicCapture}
          >
            {recording ? (
              <>
                <Square size={13} strokeWidth={1.7} />
                <span>Stop recording</span>
              </>
            ) : (
              <>
                <Mic size={14} strokeWidth={1.6} />
                <span>Record &amp; transcribe</span>
              </>
            )}
          </button>

          {recUrls[answerKey] && (
            <audio controls src={recUrls[answerKey]} style={{ height: 34, maxWidth: '100%' }} />
          )}
        </div>

        {micNote && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: 'var(--mut)',
              marginBottom: 10,
            }}
          >
            <MicOff size={14} strokeWidth={1.6} />
            <span>{micNote}</span>
          </div>
        )}

        <textarea
          className="writing-editor"
          value={currentText}
          onChange={(e) => onChangeText(answerKey, e.target.value)}
          placeholder={`Speak aloud with the timer or type your Part ${partIdx + 1} response / notes here for AI examiner scoring...`}
        />
      </div>
    </div>
  );
}
