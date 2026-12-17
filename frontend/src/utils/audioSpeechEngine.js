import { textToVisemeTimeline, alignmentToVisemeTimeline } from "./visemeEngine";

/**
 * Clean markdown, emoji, URLs, and normalize brand/abbreviation pronunciation for clear speech.
 */
export function cleanForSpeech(text) {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE00-\uFE0F]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_{1,2}(.*?)_{1,2}/g, "$1")
    .replace(/#{1,6}\s+/g, "")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/`{1,3}(.*?)`{1,3}/g, "$1")
    .replace(/^[•\-*]\s+/gm, "")
    .replace(/[*#~]/g, "")
    .replace(/\bEdutechex\b/gi, "Edu tech ex")
    .replace(/\bAI\b/g, "A I")
    .replace(/\bCVs\b/g, "C Vs")
    .replace(/\bCV\b/g, "C V")
    .replace(/\bB2B\b/gi, "B to B")
    .replace(/\bB2C\b/gi, "B to C")
    .replace(/&/g, " and ")
    .replace(/₹\s*(\d+)/g, "$1 rupees")
    .replace(/₹/g, " rupees ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Split long answers into natural speech chunks (~<=260 chars) without splitting decimals or abbreviations.
 */
export function splitIntoSpeechChunks(text, maxChars = 260) {
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return [];

  // Protect common abbreviations, initialisms (A.I., U.S.), and decimals from sentence splitting
  const guarded = cleaned
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|e\.g|i\.e|etc|vs)\./gi, "$1<DOT>")
    .replace(/\b([A-Za-z])\.([A-Za-z])\./g, "$1<DOT>$2<DOT>")
    .replace(/(\d)\.(\d)/g, "$1<DOT>$2");

  const rawSentences = guarded
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.replace(/<DOT>/g, ".").trim())
    .filter(Boolean);

  const chunks = [];
  for (const sent of rawSentences) {
    if (sent.length <= maxChars) {
      chunks.push(sent);
      continue;
    }
    const clauses = sent.split(/(?<=[,;:])\s+/).map((c) => c.trim()).filter(Boolean);
    let buffer = "";
    const pushOversized = (piece) => {
      if (piece.length <= maxChars) {
        chunks.push(piece);
        return;
      }
      const words = piece.split(/\s+/).filter(Boolean);
      let wordBuf = "";
      for (const w of words) {
        if (!wordBuf) wordBuf = w;
        else if (wordBuf.length + 1 + w.length <= maxChars) wordBuf += " " + w;
        else {
          chunks.push(wordBuf);
          wordBuf = w;
        }
      }
      if (wordBuf) chunks.push(wordBuf);
    };

    for (const clause of clauses) {
      if (!buffer) {
        if (clause.length > maxChars) pushOversized(clause);
        else buffer = clause;
      } else if (buffer.length + 1 + clause.length <= maxChars) {
        buffer += " " + clause;
      } else {
        chunks.push(buffer);
        if (clause.length > maxChars) {
          pushOversized(clause);
          buffer = "";
        } else {
          buffer = clause;
        }
      }
    }
    if (buffer) chunks.push(buffer);
  }
  return chunks.filter((c) => c.length > 0);
}

/**
 * Rank browser SpeechSynthesis voices for high clarity when used as fallback.
 */
export function pickBestVoice(voices, preferredName = null, opts = {}) {
  if (!voices || voices.length === 0) return null;
  const { excludeNames = null, preferLocalOnly = false } = opts || {};

  let pool = voices;
  if (excludeNames && excludeNames.size > 0) {
    const filtered = pool.filter((v) => !excludeNames.has(v.name));
    if (filtered.length > 0) pool = filtered;
  }
  if (preferLocalOnly) {
    const localPool = pool.filter((v) => v.localService);
    if (localPool.length > 0) pool = localPool;
  }

  if (preferredName && (!excludeNames || !excludeNames.has(preferredName))) {
    const exact = pool.find((v) => v.name === preferredName);
    if (exact) return exact;
  }

  const scored = pool.map((v) => {
    let score = 0;
    const name = v.name || "";
    const lang = v.lang || "";

    if (v.localService) score += 25;
    if (/Natural|Online/i.test(name)) score += 90;
    if (name.includes("Google UK English Male")) score += 85;
    else if (name.includes("Google US English")) score += 80;
    else if (name.includes("Google English India")) score += 75;

    if (lang === "en-IN" || lang === "en_IN") {
      score += 55;
      if (/Prabhat|Ravi|Neerja|Madhav/i.test(name)) score += 20;
    }
    if (lang.startsWith("en")) score += 35;
    else score -= 60;
    if (/David|Mark|Zira/i.test(name) && !/Natural|Online/i.test(name)) score -= 25;
    if (/Male|Guy|George|James|Ryan|Prabhat|Ravi/i.test(name)) score += 15;
    if (/Female|Zira|Susan|Hazel|Samantha/i.test(name)) score -= 10;

    return { voice: v, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice || pool[0] || voices[0];
}

/**
 * Unified Web Audio + Gapless Chunked Neural TTS + Web Speech Fallback Engine.
 */
export class AudioSpeechEngine {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.gainNode = null;
    this.analyser = null;
    this.freqData = null;
    this.timeData = null;

    this.turnId = 0;
    this.activeSources = new Set();
    this.activeAbortControllers = new Set();
    this.pendingTimers = new Set();
    this.pendingIntervals = new Set();
    this.brokenVoices = new Set();

    // Live playback sync metadata read at 60fps by AvatarCanvas
    this.isSpeaking = false;
    this.activeChunkTimeline = null;
    this.chunkStartAudioTime = 0;
    this.chunkDuration = 0;
    this.scheduledChunks = []; // { startTime, duration, timeline }
    this.fallbackMode = false;
    this.fallbackStartPerf = 0;
    this.fallbackDuration = 0;
    this.fallbackAnchorElapsed = 0;
    this.fallbackAnchorPerf = 0;
    this.serverTtsDisabledUntil = 0;
  }

  /**
   * Ensure a single AudioContext + Compressor + Gain + Analyser graph is ready and unlocked.
   */
  async ensureAudioContext() {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.15;

      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 1.0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.45;

      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.fftSize);

      this.compressor.connect(this.gainNode);
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === "suspended") {
      try {
        await Promise.race([
          this.ctx.resume(),
          new Promise((resolve) => setTimeout(resolve, 300)),
        ]);
      } catch (_) {}
    }
    return this.ctx;
  }

  disableServerTtsFor(ms = 10 * 60 * 1000) {
    this.serverTtsDisabledUntil = Math.max(this.serverTtsDisabledUntil, Date.now() + ms);
  }

  _trackTimer(id) {
    this.pendingTimers.add(id);
    return id;
  }

  _trackInterval(id) {
    this.pendingIntervals.add(id);
    return id;
  }

  _clearTimers() {
    for (const id of this.pendingTimers) clearTimeout(id);
    this.pendingTimers.clear();
    for (const id of this.pendingIntervals) clearInterval(id);
    this.pendingIntervals.clear();
  }

  /**
   * Immediately halt all speech audio, pending downloads, scheduled chunks, and fallback utterances.
   */
  stop() {
    this.turnId += 1;
    this._clearTimers();

    for (const ctrl of this.activeAbortControllers) {
      try {
        ctrl.abort();
      } catch (_) {}
    }
    this.activeAbortControllers.clear();

    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop(0);
        src.disconnect();
      } catch (_) {}
    }
    this.activeSources.clear();
    this.scheduledChunks = [];

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.__currentAssistantUtterance = null;
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch (_) {}
    }

    this.isSpeaking = false;
    this.fallbackMode = false;
    this.activeChunkTimeline = null;
  }

  dispose() {
    this.stop();
    if (this.ctx && this.ctx.state !== "closed") {
      try {
        this.ctx.close();
      } catch (_) {}
    }
    this.ctx = null;
  }

  /**
   * Fetch and decode one TTS MP3 chunk with single transient-error retry.
   */
  async _fetchAndDecodeChunk(chunkText, { ttsUrl, token, voice, speed }, localTurnId) {
    const attemptFetch = async () => {
      if (this.turnId !== localTurnId) return null;
      const ctrl = new AbortController();
      this.activeAbortControllers.add(ctrl);
      const timeoutId = setTimeout(() => ctrl.abort(), 11000);
      try {
        const headers = { "Content-Type": "application/json" };
        if (token) headers.Authorization = `Bearer ${token}`;
        const resp = await fetch(ttsUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({ text: chunkText, voice, speed }),
          signal: ctrl.signal,
        });
        clearTimeout(timeoutId);
        this.activeAbortControllers.delete(ctrl);

        if (!resp.ok) {
          const err = new Error(`TTS HTTP ${resp.status}`);
          err.status = resp.status;
          throw err;
        }
        const contentType = resp.headers?.get?.("content-type") || "";
        let buf;
        let alignment = null;
        if (contentType.includes("application/json")) {
          const payload = await resp.json();
          alignment = payload?.alignment || null;
          const b64 = payload?.audioBase64 || payload?.audio_base64 || "";
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
          buf = bytes.buffer;
        } else {
          buf = await resp.arrayBuffer();
        }
        if (this.turnId !== localTurnId) return null;
        const ctx = await this.ensureAudioContext();
        if (!ctx) throw new Error("No Web Audio context");
        const audioBuffer = await ctx.decodeAudioData(buf);
        return { audioBuffer, alignment };
      } catch (e) {
        clearTimeout(timeoutId);
        this.activeAbortControllers.delete(ctrl);
        throw e;
      }
    };

    try {
      return await attemptFetch();
    } catch (firstErr) {
      if (firstErr?.name === "AbortError" || this.turnId !== localTurnId) return null;
      const status = firstErr?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404 || status === 501 || status === 503) {
        throw firstErr;
      }
      // Single transient network retry after 450ms
      await new Promise((res) => {
        const tid = this._trackTimer(setTimeout(res, 450));
        return tid;
      });
      if (this.turnId !== localTurnId) return null;
      return await attemptFetch();
    }
  }

  /**
   * Speak full answer smoothly with gapless Web Audio chunk pipelining and SpeechSynthesis fallback.
   */
  async speak(text, opts = {}) {
    const {
      ttsUrl = "/api/tts",
      token = "",
      serverVoice = "onyx",
      fallbackVoiceName = "",
      speed = 1.0,
      onStart,
      onChunk,
      onEnd,
      onError,
    } = opts;

    this.stop();
    const localTurnId = this.turnId;
    const chunks = splitIntoSpeechChunks(text);

    if (chunks.length === 0) {
      onEnd?.();
      return;
    }

    const canTryServer = Date.now() > this.serverTtsDisabledUntil;

    if (canTryServer) {
      const ctx = await this.ensureAudioContext();
      if (this.turnId !== localTurnId) return;

      if (ctx && ctx.state === "running") {
        let spokenChunksCount = 0;
        try {
          // Prefetch pipeline: start fetching chunk 0 + chunk 1 concurrently for instant gapless flow.
          // Always catch inside the stored promise so an unselected prefetch never leaks an unhandled rejection.
          const decodedPromises = chunks.map(() => null);
          const startFetch = (idx) => {
            if (idx >= chunks.length || decodedPromises[idx] || this.turnId !== localTurnId) return;
            decodedPromises[idx] = this._fetchAndDecodeChunk(
              chunks[idx],
              { ttsUrl, token, voice: serverVoice, speed },
              localTurnId
            ).then(
              (buffer) => ({ buffer, error: null }),
              (error) => ({ buffer: null, error })
            );
          };

          startFetch(0);
          if (chunks.length > 1) startFetch(1);

          const firstResult = await decodedPromises[0];
          if (this.turnId !== localTurnId) return;
          if (firstResult?.error) throw firstResult.error;
          const firstPayload = firstResult?.buffer;
          const firstBuf = firstPayload?.audioBuffer || firstPayload;
          if (!firstBuf) throw new Error("Empty decoded buffer");

          this.isSpeaking = true;
          this.fallbackMode = false;
          onStart?.();

          let nextStartTime = ctx.currentTime + 0.025;
          let finalScheduledSource = null;
          let allScheduled = false;

          const attachOnEnded = (src) => {
            src.onended = () => {
              this.activeSources.delete(src);
              if (allScheduled && src === finalScheduledSource && this.turnId === localTurnId) {
                this.isSpeaking = false;
                this.scheduledChunks = [];
                this.activeChunkTimeline = null;
                onEnd?.();
              }
            };
          };

          for (let i = 0; i < chunks.length; i++) {
            if (this.turnId !== localTurnId) return;
            // Keep 1-2 chunks pre-decoded ahead of playback
            if (i + 2 < chunks.length) startFetch(i + 2);

            let chunkPayload = firstPayload;
            if (i > 0) {
              const res = await decodedPromises[i];
              if (this.turnId !== localTurnId) return;
              if (res?.error) throw res.error;
              chunkPayload = res?.buffer || null;
            }
            const audioBuffer = chunkPayload?.audioBuffer || chunkPayload;
            if (!audioBuffer) continue;

            const startTime = Math.max(ctx.currentTime + 0.01, nextStartTime);
            const timeline =
              alignmentToVisemeTimeline(chunkPayload?.alignment, audioBuffer.duration) ||
              textToVisemeTimeline(chunks[i], audioBuffer.duration);

            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(this.compressor);

            this.activeSources.add(source);
            this.scheduledChunks.push({
              index: i,
              text: chunks[i],
              startTime,
              endTime: startTime + audioBuffer.duration,
              duration: audioBuffer.duration,
              timeline,
            });

            finalScheduledSource = source;
            attachOnEnded(source);
            source.start(startTime);
            spokenChunksCount = i + 1;
            onChunk?.(i, chunks[i]);
            nextStartTime = startTime + audioBuffer.duration;
          }

          allScheduled = true;
          if (!finalScheduledSource && this.turnId === localTurnId) {
            this.isSpeaking = false;
            onEnd?.();
          } else if (finalScheduledSource && !this.activeSources.has(finalScheduledSource) && this.turnId === localTurnId) {
            this.isSpeaking = false;
            this.scheduledChunks = [];
            this.activeChunkTimeline = null;
            onEnd?.();
          }
          return;
        } catch (err) {
          if (this.turnId !== localTurnId) return;
          console.warn("[AudioSpeechEngine] Server TTS fallback triggered:", err?.message || err);
          if (
            err?.status === 401 ||
            err?.status === 403 ||
            err?.status === 404 ||
            err?.status === 501 ||
            err?.status === 503
          ) {
            // Back off server retries for 10 minutes when endpoint is unavailable/unconfigured
            this.disableServerTtsFor(10 * 60 * 1000);
          }
          // Clean up any partial scheduled audio before clean Web Speech fallback
          for (const src of this.activeSources) {
            try {
              src.onended = null;
              src.stop(0);
              src.disconnect();
            } catch (_) {}
          }
          this.activeSources.clear();
          this.scheduledChunks = [];
          const remaining = spokenChunksCount > 0 ? chunks.slice(spokenChunksCount) : chunks;
          if (remaining.length === 0) {
            this.isSpeaking = false;
            onEnd?.();
            return;
          }
          this._speakWithWebSpeechFallback(remaining, {
            localTurnId,
            fallbackVoiceName,
            speed,
            onStart,
            onChunk,
            onEnd,
            onError,
          });
          return;
        }
      }
    }

    // Fallback: Upgraded Web Speech API with boundary-anchored phoneme viseme sync
    this._speakWithWebSpeechFallback(chunks, {
      localTurnId,
      fallbackVoiceName,
      speed,
      onStart,
      onChunk,
      onEnd,
      onError,
    });
  }

  _speakWithWebSpeechFallback(chunks, { localTurnId, fallbackVoiceName, speed, onStart, onChunk, onEnd, onError }) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      this.isSpeaking = false;
      onError?.(new Error("No speech engine available in this browser"));
      return;
    }

    // Keep fallback chunks <= 140 chars to prevent Chromium's ~15s SpeechSynthesis stall bug
    const fallbackChunks = chunks.flatMap((c) => splitIntoSpeechChunks(c, 140));
    if (fallbackChunks.length === 0) {
      this.isSpeaking = false;
      onEnd?.();
      return;
    }

    this.fallbackMode = true;
    let startedNotified = false;

    const finishSuccess = () => {
      if (this.turnId !== localTurnId) return;
      this._clearTimers();
      this.isSpeaking = false;
      this.fallbackMode = false;
      this.activeChunkTimeline = null;
      onEnd?.();
    };

    const failPlayback = (err) => {
      if (this.turnId !== localTurnId) return;
      this._clearTimers();
      this.isSpeaking = false;
      this.fallbackMode = false;
      this.activeChunkTimeline = null;
      if (startedNotified) {
        onEnd?.();
      } else {
        onError?.(err instanceof Error ? err : new Error(String(err || "Speech playback failed")));
      }
    };

    const speakChunkIdx = (idx, useLocalFallback = false) => {
      if (this.turnId !== localTurnId) return;
      if (idx >= fallbackChunks.length) {
        finishSuccess();
        return;
      }

      const chunkText = fallbackChunks[idx];
      // Calibrated speaking rate (~11.5 chars/sec scaled by rate/speed)
      const speechRate = Math.min(1.4, Math.max(0.75, 0.96 * speed));
      const estDuration = Math.max(0.6, chunkText.length / (11.5 * speechRate));
      const timeline = textToVisemeTimeline(chunkText, estDuration);

      const utt = new SpeechSynthesisUtterance(chunkText);
      window.__currentAssistantUtterance = utt;
      utt.rate = speechRate;
      utt.pitch = 1.0;
      utt.volume = 1.0;

      const voices = window.speechSynthesis.getVoices() || [];
      const chosen = pickBestVoice(voices, useLocalFallback ? null : fallbackVoiceName, {
        excludeNames: this.brokenVoices,
        preferLocalOnly: useLocalFallback,
      });
      if (chosen) {
        utt.voice = chosen;
        if (chosen.lang) utt.lang = chosen.lang;
      } else {
        utt.lang = "en-IN";
      }

      let chunkSettled = false;
      let hasStarted = false;
      let startPerf = 0;
      let startWatchdog = null;
      let endMonitor = null;

      const clearWatchdogs = () => {
        if (startWatchdog) {
          clearTimeout(startWatchdog);
          this.pendingTimers.delete(startWatchdog);
          startWatchdog = null;
        }
        if (endMonitor) {
          clearInterval(endMonitor);
          this.pendingIntervals.delete(endMonitor);
          endMonitor = null;
        }
      };

      const retryWithLocalVoice = (reason) => {
        if (chunkSettled || this.turnId !== localTurnId) return;
        chunkSettled = true;
        clearWatchdogs();
        if (chosen?.name) this.brokenVoices.add(chosen.name);
        try {
          if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
            window.speechSynthesis.cancel();
          }
        } catch (_) {}
        if (!useLocalFallback) {
          console.warn("[AudioSpeechEngine] Retrying speech with local browser voice:", reason);
          this._trackTimer(setTimeout(() => speakChunkIdx(idx, true), 80));
        } else {
          failPlayback(new Error(reason || "Browser speech synthesis did not start"));
        }
      };

      utt.onstart = () => {
        if (chunkSettled || this.turnId !== localTurnId) return;
        hasStarted = true;
        startPerf = performance.now();
        if (startWatchdog) {
          clearTimeout(startWatchdog);
          this.pendingTimers.delete(startWatchdog);
          startWatchdog = null;
        }

        this.isSpeaking = true;
        this.activeChunkTimeline = timeline;
        this.fallbackDuration = estDuration;
        this.fallbackAnchorPerf = startPerf;
        this.fallbackAnchorElapsed = 0;
        if (!startedNotified) {
          startedNotified = true;
          onStart?.();
        }
        onChunk?.(idx, chunkText);

        // End watchdog + Chrome pause keepalive so "Speaking..." can never hang indefinitely
        const maxChunkMs = Math.max(4500, estDuration * 2300 + 2500);
        endMonitor = this._trackInterval(
          setInterval(() => {
            if (chunkSettled || this.turnId !== localTurnId) {
              clearWatchdogs();
              return;
            }
            if (typeof document !== "undefined" && !document.hidden && window.speechSynthesis.paused) {
              try {
                window.speechSynthesis.resume();
              } catch (_) {}
            }
            const elapsedMs = performance.now() - startPerf;
            const synthDone =
              elapsedMs > 900 && !window.speechSynthesis.speaking && !window.speechSynthesis.pending;
            if (elapsedMs >= maxChunkMs || synthDone) {
              chunkSettled = true;
              clearWatchdogs();
              speakChunkIdx(idx + 1, useLocalFallback);
            }
          }, 400)
        );
      };

      utt.onboundary = (e) => {
        if (chunkSettled || this.turnId !== localTurnId) return;
        if (typeof e.charIndex === "number" && timeline.wordOffsets.length > 0) {
          let matched = timeline.wordOffsets[0];
          for (const wo of timeline.wordOffsets) {
            if (wo.charIndex <= e.charIndex) matched = wo;
            else break;
          }
          const nowPerf = performance.now();
          const projected =
            this.fallbackAnchorElapsed + Math.max(0, (nowPerf - this.fallbackAnchorPerf) / 1000);
          const targetElapsed = matched.tStart;
          const drift = Math.abs(targetElapsed - projected);
          this.fallbackAnchorElapsed =
            drift > 0.22 ? targetElapsed : projected * 0.4 + targetElapsed * 0.6;
          this.fallbackAnchorPerf = nowPerf;
        }
      };

      utt.onend = () => {
        if (chunkSettled || this.turnId !== localTurnId) return;
        chunkSettled = true;
        clearWatchdogs();
        speakChunkIdx(idx + 1, useLocalFallback);
      };

      utt.onerror = (e) => {
        if (chunkSettled || this.turnId !== localTurnId) return;
        if (e.error === "interrupted" || e.error === "canceled") {
          chunkSettled = true;
          clearWatchdogs();
          return;
        }
        console.warn("[AudioSpeechEngine] WebSpeech chunk notice:", e.error);
        if (
          !hasStarted &&
          !useLocalFallback &&
          chosen &&
          ["network", "synthesis-failed", "audio-busy", "voice-unavailable", "language-unavailable"].includes(e.error)
        ) {
          retryWithLocalVoice(`WebSpeech error: ${e.error}`);
          return;
        }
        chunkSettled = true;
        clearWatchdogs();
        if (!startedNotified && (e.error === "not-allowed" || e.error === "audio-busy")) {
          failPlayback(new Error(`Speech playback blocked (${e.error})`));
          return;
        }
        speakChunkIdx(idx + 1, useLocalFallback);
      };

      // Guard against silent Chromium SpeechSynthesis hangs where neither onstart nor onerror fires
      startWatchdog = this._trackTimer(
        setTimeout(() => {
          if (!hasStarted && !chunkSettled && this.turnId === localTurnId) {
            if (!useLocalFallback && chosen) {
              retryWithLocalVoice("Voice start timeout");
            } else {
              failPlayback(new Error("Browser speech playback timed out"));
            }
          }
        }, 1600)
      );

      try {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        window.speechSynthesis.speak(utt);
      } catch (err) {
        chunkSettled = true;
        clearWatchdogs();
        failPlayback(err);
      }
    };

    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      this._trackTimer(setTimeout(() => speakChunkIdx(0, false), 80));
    } else {
      speakChunkIdx(0, false);
    }
  }

  /**
   * 60fps timeline + Web Audio Analyser snapshot consumed by AvatarCanvas.
   */
  getPlaybackSnapshot() {
    if (!this.isSpeaking) {
      return {
        isSpeaking: false,
        analyser: null,
        freqData: null,
        timeData: null,
        timeline: null,
        elapsedSec: 0,
      };
    }

    if (this.fallbackMode) {
      const elapsedSec =
        this.fallbackAnchorElapsed + Math.max(0, (performance.now() - this.fallbackAnchorPerf) / 1000);
      return {
        isSpeaking: true,
        analyser: null,
        freqData: null,
        timeData: null,
        timeline: this.activeChunkTimeline,
        elapsedSec,
      };
    }

    const nowAudio = this.ctx ? this.ctx.currentTime : 0;
    let activeChunk = null;
    for (const c of this.scheduledChunks) {
      if (nowAudio >= c.startTime - 0.02 && nowAudio <= c.endTime + 0.03) {
        activeChunk = c;
        break;
      }
    }

    if (!activeChunk && this.scheduledChunks.length > 0) {
      // Between pre-buffered chunks or slightly before chunk 0 starts
      const upcoming = this.scheduledChunks.find((c) => nowAudio < c.startTime);
      if (upcoming) activeChunk = upcoming;
    }

    return {
      isSpeaking: true,
      analyser: this.analyser,
      freqData: this.freqData,
      timeData: this.timeData,
      timeline: activeChunk ? activeChunk.timeline : null,
      elapsedSec: activeChunk ? Math.max(0, nowAudio - activeChunk.startTime) : 0,
    };
  }
}
