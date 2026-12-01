// transcriber.js — streams one audio source to Deepgram and reports text back.
// We run two of these at once: one for your mic ("me") and one for the
// dialer tab ("client"). Because they're separate, labels are always right.

const DEEPGRAM_URL =
  "wss://api.deepgram.com/v1/listen?" +
  new URLSearchParams({
    model: "nova-3",
    language: "en-US",
    smart_format: "true",
    interim_results: "true",  // show words while the person is still talking
    endpointing: "300",       // ms of silence that ends a sentence
    utterance_end_ms: "1000", // ms of silence that ends a turn
  });

export class Transcriber {
  /**
   * @param {MediaStream} stream  audio to transcribe
   * @param {string} apiKey       Deepgram key
   * @param {object} handlers     { onInterim(text), onFinal(text), onTurnEnd(), onStatus(state, detail) }
   */
  constructor(stream, apiKey, handlers) {
    this.stream = new MediaStream(stream.getAudioTracks());
    this.apiKey = apiKey;
    this.h = handlers;
    this.stopped = false;
    this.retries = 0;
  }

  start() {
    this.h.onStatus("connecting");
    const ws = new WebSocket(DEEPGRAM_URL, ["token", this.apiKey]);
    this.ws = ws;

    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.retries = 0;
      this.h.onStatus("live");
      // MediaRecorder turns raw audio into small compressed chunks (WebM/Opus),
      // which Deepgram understands without any extra settings.
      this.recorder = new MediaRecorder(this.stream, { mimeType: "audio/webm;codecs=opus" });
      this.recorder.ondataavailable = (e) => {
        if (e.data.size > 0 && ws.readyState === WebSocket.OPEN) ws.send(e.data);
      };
      this.recorder.start(250); // send a chunk every 250 ms
    };

    ws.onmessage = (msg) => {
      let data;
      try { data = JSON.parse(msg.data); } catch { return; }
      if (data.type === "Results") {
        const text = data.channel?.alternatives?.[0]?.transcript || "";
        if (data.is_final) {
          if (text) this.h.onFinal(text);
          if (data.speech_final) this.h.onTurnEnd();
        } else if (text) {
          this.h.onInterim(text);
        }
      } else if (data.type === "UtteranceEnd") {
        this.h.onTurnEnd();
      }
    };

    ws.onerror = () => {}; // details arrive in onclose

    ws.onclose = (e) => {
      this.stopRecorder();
      if (this.stopped) return;
      // If we never connected at all, it's almost always a wrong key,
      // no credit left, or no internet. Retrying won't help.
      if (!opened) {
        this.h.onStatus("error", "Couldn't connect to Deepgram. Check your Deepgram key in Settings and your internet.");
        return;
      }
      if (this.retries < 3) {
        this.retries += 1;
        this.h.onStatus("connecting", `Connection dropped, reconnecting (try ${this.retries} of 3)…`);
        setTimeout(() => !this.stopped && this.start(), 1000 * this.retries);
      } else {
        this.h.onStatus("error", "Lost the connection to Deepgram. Check your internet, then start the call again.");
      }
    };
  }

  stopRecorder() {
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    this.recorder = null;
  }

  stop() {
    this.stopped = true;
    this.stopRecorder();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      // Ask Deepgram to finish the last words, then close.
      this.ws.send(JSON.stringify({ type: "CloseStream" }));
      setTimeout(() => this.ws.close(), 1500);
    }
    this.h.onStatus("off");
  }
}
