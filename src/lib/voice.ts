import type { VoiceConfig } from '../types/aether';
import { aetherApi } from './api';

export interface BrowserVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

export function listAvailableBrowserVoices(): BrowserVoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices().map((v) => ({
    voiceURI: v.voiceURI,
    name: v.name,
    lang: v.lang,
  }));
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

function splitIntoSentences(text: string): string[] {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' Code block omitted from speech. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_#>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];
  const matches = cleaned.match(/[^.!?।]+[.!?।]*\s*/g);
  return matches ? matches.map((s) => s.trim()).filter(Boolean) : [cleaned];
}

export class VoiceController {
  private activeAudio: HTMLAudioElement | null = null;
  private activeToken = 0;
  private recognition: { stop: () => void; abort: () => void } | null = null;
  private micStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private meterRaf = 0;

  stopSpeaking(): void {
    this.activeToken += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.src = '';
      this.activeAudio = null;
    }
  }

  async speak(
    text: string,
    config: VoiceConfig,
    callbacks: {
      onStart?: () => void;
      onEnd?: () => void;
      onAmplitude?: (level: number) => void;
      onError?: (msg: string) => void;
    } = {},
  ): Promise<void> {
    this.stopSpeaking();
    const token = ++this.activeToken;
    const cleanText = text.trim();
    if (!cleanText) return;

    callbacks.onStart?.();

    if (config.provider === 'gemini-tts') {
      try {
        const res = await aetherApi.synthesizeSpeech({
          text: cleanText,
          voiceName: config.geminiVoiceName,
          tone: config.tone,
        });
        if (token !== this.activeToken) return;

        const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
        audio.playbackRate = config.speed;
        this.activeAudio = audio;

        let pulseTimer = 0;
        const startPulse = () => {
          pulseTimer = window.setInterval(() => {
            if (!this.activeAudio || this.activeAudio.paused) return;
            callbacks.onAmplitude?.(0.35 + Math.random() * 0.45);
          }, 90);
        };
        const cleanup = () => {
          window.clearInterval(pulseTimer);
          callbacks.onAmplitude?.(0);
          if (this.activeAudio === audio) this.activeAudio = null;
          callbacks.onEnd?.();
        };

        audio.onended = cleanup;
        audio.onerror = () => {
          cleanup();
          callbacks.onError?.('Audio playback failed.');
        };
        startPulse();
        await audio.play();
        return;
      } catch (err) {
        if (token !== this.activeToken) return;
        callbacks.onError?.(
          err instanceof Error
            ? `${err.message} Falling back to browser speech.`
            : 'Neural TTS unavailable; falling back to browser speech.',
        );
      }
    }

    // Browser Web Speech API with sentence-level streaming & natural pauses
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks.onAmplitude?.(0);
      callbacks.onEnd?.();
      callbacks.onError?.('Speech synthesis is unavailable in this browser.');
      return;
    }

    const sentences = splitIntoSentences(cleanText);
    const voices = window.speechSynthesis.getVoices();
    const selectedVoice =
      voices.find((v) => v.voiceURI === config.browserVoiceURI) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(config.language.slice(0, 2).toLowerCase())) ||
      voices[0];

    let index = 0;
    const speakNext = () => {
      if (token !== this.activeToken) return;
      if (index >= sentences.length) {
        callbacks.onAmplitude?.(0);
        callbacks.onEnd?.();
        return;
      }

      const utter = new SpeechSynthesisUtterance(sentences[index]);
      if (selectedVoice) utter.voice = selectedVoice;
      utter.lang = config.language;
      utter.rate = config.speed;
      utter.pitch = config.pitch;

      let cadenceInterval = 0;
      utter.onstart = () => {
        cadenceInterval = window.setInterval(() => {
          if (token === this.activeToken) {
            callbacks.onAmplitude?.(0.28 + Math.random() * 0.52);
          }
        }, 100);
      };
      utter.onend = () => {
        window.clearInterval(cadenceInterval);
        if (token !== this.activeToken) return;
        index += 1;
        // Natural subtle breath pause between sentences
        window.setTimeout(speakNext, 160);
      };
      utter.onerror = () => {
        window.clearInterval(cadenceInterval);
        callbacks.onAmplitude?.(0);
        callbacks.onEnd?.();
      };

      window.speechSynthesis.speak(utter);
    };

    speakNext();
  }

  async startListening(
    language: VoiceConfig['language'],
    callbacks: {
      onInterim?: (text: string) => void;
      onFinal?: (text: string) => void;
      onAmplitude?: (level: number) => void;
      onEnd?: () => void;
      onError?: (msg: string) => void;
    },
  ): Promise<void> {
    this.stopListening();

    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };

    const RecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      callbacks.onError?.('Speech recognition is not supported in this browser. Type your message instead.');
      callbacks.onEnd?.();
      return;
    }

    // Optional live microphone amplitude metering for the 3D Orb
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.audioCtx = new AudioContext();
        const source = this.audioCtx.createMediaStreamSource(this.micStream);
        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          if (!this.micStream) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.min(1, Math.sqrt(sum / data.length) * 4.5);
          callbacks.onAmplitude?.(rms);
          this.meterRaf = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      }
    } catch {
      // Microphone visualization is optional; continue with SpeechRecognition
    }

    const rec = new RecognitionCtor();
    rec.lang = language;
    rec.interimResults = true;
    rec.continuous = false;

    let finalTranscript = '';
    rec.onresult = (event) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalTranscript += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      if (interim) callbacks.onInterim?.(interim.trim());
      if (finalTranscript.trim()) callbacks.onInterim?.(finalTranscript.trim());
    };

    rec.onerror = (ev) => {
      callbacks.onError?.(
        ev.error === 'not-allowed'
          ? 'Microphone permission was denied.'
          : `Voice recognition error: ${ev.error}`,
      );
      this.cleanupMic();
      callbacks.onEnd?.();
    };

    rec.onend = () => {
      this.cleanupMic();
      callbacks.onAmplitude?.(0);
      if (finalTranscript.trim()) {
        callbacks.onFinal?.(finalTranscript.trim());
      }
      callbacks.onEnd?.();
    };

    this.recognition = rec;
    rec.start();
  }

  private cleanupMic(): void {
    cancelAnimationFrame(this.meterRaf);
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }

  stopListening(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    this.cleanupMic();
  }
}

export const voiceController = new VoiceController();
