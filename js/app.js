// app.js — the main brain of the app. It wires the buttons, the consent step,
// audio capture, the live transcript, objection pop-ups, and saving.

import { parseLibrary, findObjection, libraryAsText } from "./library.js";
import { Transcriber } from "./transcriber.js";
import { askCoach } from "./ai.js";
import { DEMO_CALL } from "./demo.js";

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// Settings (saved in this browser only, via localStorage)
// ---------------------------------------------------------------------------
const DEFAULT_SETTINGS = {
  deepgramKey: "",
  claudeKey: "",
  aiEnabled: false,
  consentText:
    "Before we get started, I want to let you know this call is being recorded and transcribed for quality and training purposes. Is that okay with you?",
  privateScripts: "",
  textSize: "normal",
};
let settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem("callcoach-settings") || "{}") };
const saveSettings = () => localStorage.setItem("callcoach-settings", JSON.stringify(settings));
const aiOn = () => settings.aiEnabled && settings.claudeKey.trim().length > 0;

// ---------------------------------------------------------------------------
// Rebuttal library
// ---------------------------------------------------------------------------
let library = [];
let libraryText = "";

async function loadLibrary() {
  let md = "";
  try {
    const res = await fetch("rebuttals.md", { cache: "no-cache" });
    md = res.ok ? await res.text() : "";
  } catch { /* handled below */ }
  if (!md) showBanner("Couldn't load rebuttals.md. Suggestions will only come from your private scripts or AI.", "error");
  library = [...parseLibrary(settings.privateScripts || "", "private"), ...parseLibrary(md, "general")];
  libraryText = libraryAsText(library);
  renderQuickButtons();
}

function renderQuickButtons() {
  const list = $("quickList");
  list.innerHTML = "";
  const seen = new Set();
  for (const entry of library) {
    const key = entry.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const b = document.createElement("button");
    b.textContent = entry.name;
    b.onclick = () => showCard({ ...entry, heard: "" }, "manual");
    list.appendChild(b);
  }
}

// ---------------------------------------------------------------------------
// Call state
// ---------------------------------------------------------------------------
const call = {
  active: false,
  mode: null,        // "live" | "demo" | "typed" | "audio" | "manual"
  test: false,
  consent: null,     // true | false
  consentAt: null,
  startedAt: null,
  lines: [],         // { speaker, text, t }
  objections: [],    // { t, name, heard, response, source }
  pending: { me: "", client: "" },   // finished words of the current turn
  interimEl: { me: null, client: null },
  flaggedThisTurn: new Set(),
  transcribers: [],
  streams: [],
  timers: [],
  aiSeq: 0,
  aiErrorShown: false,
};

function resetCall() {
  Object.assign(call, {
    active: false, mode: null, test: false, consent: null, consentAt: null, startedAt: null,
    lines: [], objections: [], pending: { me: "", client: "" }, interimEl: { me: null, client: null },
    flaggedThisTurn: new Set(), transcribers: [], streams: [], timers: [], aiSeq: 0, aiErrorShown: false,
  });
  $("transcript").innerHTML = "";
  $("transcript").appendChild(emptyHint);
  emptyHint.hidden = false;
  hideCard();
  hideBanner();
}
const emptyHint = $("transcriptEmpty");

// ---------------------------------------------------------------------------
// Small UI helpers
// ---------------------------------------------------------------------------
function showBanner(text, kind = "") {
  const b = $("banner");
  b.textContent = text;
  b.className = "banner " + kind;
  b.hidden = false;
}
function hideBanner() { $("banner").hidden = true; }

function setPill(id, state) { $(id).dataset.state = state; }

function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
const elapsed = () => (call.startedAt ? Date.now() - call.startedAt : 0);

let timerHandle = null;
function startTimer() {
  $("timer").hidden = false;
  timerHandle = setInterval(() => ($("timer").textContent = clock(elapsed())), 500);
}
function stopTimer() { clearInterval(timerHandle); $("timer").hidden = true; $("timer").textContent = "00:00"; }

function setCallingUI(on) {
  $("startBtn").hidden = on;
  $("endBtn").hidden = !on;
  $("testBtn").disabled = on;
  $("typeBar").hidden = !(on && call.mode === "typed");
  const tag = $("modeTag");
  tag.hidden = !on || !(call.test || call.mode === "manual");
  tag.textContent = call.mode === "manual" ? "MANUAL MODE: NOT LISTENING" : "TEST MODE";
  setPill("pillAi", on && aiOn() ? "on" : "off");
}

// ---------------------------------------------------------------------------
// Transcript
// ---------------------------------------------------------------------------
function scrollDown() { const t = $("transcript"); t.scrollTop = t.scrollHeight; }

function makeLineEl(speaker, text, t, interim = false) {
  emptyHint.hidden = true;
  const el = document.createElement("div");
  el.className = `line ${speaker}${interim ? " interim" : ""}`;
  const who = document.createElement("span");
  who.className = "who";
  who.textContent = speaker === "me" ? "ME" : "CLIENT";
  const time = document.createElement("span");
  time.className = "time";
  time.textContent = clock(t);
  const body = document.createElement("span");
  body.className = "text";
  body.textContent = text;
  el.append(time, who, body);
  $("transcript").appendChild(el);
  scrollDown();
  return el;
}

// Words still being spoken (gray, italic) — replaced as more words arrive.
function showInterim(speaker, text) {
  const full = (call.pending[speaker] + " " + text).trim();
  if (!call.interimEl[speaker]) call.interimEl[speaker] = makeLineEl(speaker, full, elapsed(), true);
  else call.interimEl[speaker].querySelector(".text").textContent = full;
  scrollDown();
}

// A chunk of words Deepgram is sure about. Check it for objections right away.
function addFinal(speaker, text) {
  call.pending[speaker] = (call.pending[speaker] + " " + text).trim();
  showInterim(speaker, "");
  if (speaker === "client") checkKeywords(call.pending.client, null);
}

// The person stopped talking: lock the line in.
function endTurn(speaker) {
  const text = call.pending[speaker].trim();
  call.pending[speaker] = "";
  if (call.interimEl[speaker]) { call.interimEl[speaker].remove(); call.interimEl[speaker] = null; }
  if (!text) return;
  commitLine(speaker, text);
}

function commitLine(speaker, text) {
  const t = elapsed();
  call.lines.push({ speaker, text, t });
  const el = makeLineEl(speaker, text, t);
  if (speaker === "client") {
    checkKeywords(text, el);
    checkWithAI(text, el);
  }
  call.flaggedThisTurn = new Set();
}

// ---------------------------------------------------------------------------
// Objection detection
// ---------------------------------------------------------------------------
let lastShown = { name: "", at: 0 };

function checkKeywords(text, lineEl) {
  const hit = findObjection(text, library);
  if (!hit) return;
  if (lineEl) lineEl.classList.add("flagged");
  if (call.flaggedThisTurn.has(hit.name)) return; // already shown for this turn
  call.flaggedThisTurn.add(hit.name);
  // Don't flash the same card over and over if the client repeats themselves.
  if (lastShown.name === hit.name && Date.now() - lastShown.at < 20000) return;
  showCard({ ...hit, heard: text }, hit.source);
}

async function checkWithAI(text, lineEl) {
  if (!aiOn() || text.split(/\s+/).length < 3) return;
  const mySeq = ++call.aiSeq;
  const recent = call.lines.slice(-12);
  try {
    const result = await askCoach(settings.claudeKey.trim(), libraryText, recent, text);
    if (!call.active || mySeq < call.aiSeq - 1) return; // stale answer, conversation moved on
    if (!result) return;
    if (lineEl) lineEl.classList.add("flagged");
    showCard(
      { name: result.objection_name, response: result.response, tip: result.tip, check: result.check_this, heard: text },
      "ai"
    );
  } catch (err) {
    console.error(err);
    if (!call.aiErrorShown) {
      call.aiErrorShown = true;
      showBanner("AI suggestions aren't working (" + (err?.message || "error").slice(0, 120) + "). Free phrase matching still works.", "error");
    }
    setPill("pillAi", "error");
  }
}

const SOURCE_LABEL = { private: "Your script", agency: "Agency script", general: "Library", ai: "AI", manual: "You picked" };

function showCard(entry, source) {
  lastShown = { name: entry.name, at: Date.now() };
  const card = $("card");
  card.classList.remove("empty", "show");
  void card.offsetWidth; // restart the pop animation
  card.classList.add("show");
  card.querySelector(".card-empty").hidden = true;
  card.querySelector(".card-body").hidden = false;
  $("cardName").textContent = entry.name;
  const badge = $("cardSource");
  badge.textContent = SOURCE_LABEL[source] || source;
  badge.className = "badge " + source;
  $("cardResponse").textContent = entry.response;
  $("cardTip").textContent = entry.tip || "";
  $("cardTip").hidden = !entry.tip;
  $("cardCheck").textContent = entry.check || "";
  $("cardCheck").hidden = !entry.check;
  $("cardHeard").textContent = entry.heard ? `Heard: "${entry.heard}"` : "";

  if (call.active) {
    call.objections.push({ t: elapsed(), name: entry.name, heard: entry.heard || "", response: entry.response, source });
  }
}

function hideCard() {
  const card = $("card");
  card.classList.add("empty");
  card.classList.remove("show");
  card.querySelector(".card-empty").hidden = false;
  card.querySelector(".card-body").hidden = true;
}

// ---------------------------------------------------------------------------
// Consent step (shown before every call, real or test)
// ---------------------------------------------------------------------------
function askConsent(isTest) {
  return new Promise((resolve) => {
    const dlg = $("consentDlg");
    $("consentText").textContent = settings.consentText;
    $("consentNote").textContent = isTest
      ? "Practice run. On real calls, read this to the client before the app starts listening:"
      : "Read this to the client before the app starts listening:";
    const finish = (answer) => { dlg.close(); resolve(answer); };
    $("consentYes").onclick = () => finish("yes");
    $("consentNo").onclick = () => finish("no");
    $("consentCancel").onclick = () => finish("cancel");
    dlg.oncancel = (e) => { e.preventDefault(); finish("cancel"); };
    dlg.showModal();
  });
}

// ---------------------------------------------------------------------------
// Starting calls
// ---------------------------------------------------------------------------
function beginCall(mode, consentAnswer) {
  resetCall();
  call.active = true;
  call.mode = consentAnswer === "no" ? "manual" : mode;
  call.test = mode !== "live";
  call.consent = consentAnswer === "yes";
  call.consentAt = new Date();
  call.startedAt = Date.now();
  startTimer();
  setCallingUI(true);
  if (call.mode === "manual") {
    showBanner("Consent not given. The app is NOT listening and nothing will be saved. Use the objection buttons below if you need a rebuttal.", "info");
    $("quickWrap").open = true;
  }
}

async function startLiveCall() {
  if (!settings.deepgramKey.trim()) {
    openSettings("Add your Deepgram key first. It's free to sign up, see the README.");
    return;
  }
  const answer = await askConsent(false);
  if (answer === "cancel") return;
  beginCall("live", answer);
  if (answer === "no") return;

  // 1) The client's voice: capture the sound of your dialer's browser tab.
  let tabStream;
  try {
    showBanner("Pick your DIALER tab in the pop-up, and make sure \"Also share tab audio\" is ON.", "info");
    tabStream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: "browser" },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      preferCurrentTab: false,
      selfBrowserSurface: "exclude",
      surfaceSwitching: "exclude",
      systemAudio: "exclude",
    });
  } catch {
    showBanner("Client audio wasn't shared, so the call wasn't started. Press Start call and pick your dialer tab.", "error");
    return stopEverything(false);
  }
  if (tabStream.getAudioTracks().length === 0) {
    tabStream.getTracks().forEach((t) => t.stop());
    showBanner("No audio came from that tab. Start again, pick the DIALER tab, and turn ON \"Also share tab audio\".", "error");
    return stopEverything(false);
  }
  call.streams.push(tabStream);
  tabStream.getAudioTracks()[0].addEventListener("ended", () => {
    if (call.active) showBanner("You stopped sharing the dialer tab, so the client is no longer being transcribed.", "error");
  });

  // 2) Your voice: the microphone.
  let micStream;
  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    showBanner("Microphone permission was blocked. Allow the mic for this page (click the icon in the address bar), then try again.", "error");
    return stopEverything(false);
  }
  call.streams.push(micStream);
  hideBanner();

  startTranscriber(micStream, "me", "pillMe");
  startTranscriber(tabStream, "client", "pillClient");
}

function startTranscriber(stream, speaker, pillId) {
  const tr = new Transcriber(stream, settings.deepgramKey.trim(), {
    onInterim: (text) => showInterim(speaker, text),
    onFinal: (text) => addFinal(speaker, text),
    onTurnEnd: () => endTurn(speaker),
    onStatus: (state, detail) => {
      setPill(pillId, state);
      if (detail) showBanner(detail, state === "error" ? "error" : "");
      else if (state === "live") hideBanner();
    },
  });
  call.transcribers.push(tr);
  tr.start();
}

// Test ▸ Play practice call: feeds the fake call through the same pipeline.
async function startDemo() {
  const answer = await askConsent(true);
  if (answer === "cancel") return;
  beginCall("demo", answer);
  if (answer === "no") return;
  let delay = 0;
  for (const line of DEMO_CALL) {
    delay += line.wait * 1000;
    const words = line.text.split(" ");
    // Show the words appearing gradually, like real speech.
    words.forEach((_, i) => {
      const h = setTimeout(() => showInterim(line.speaker, words.slice(0, i + 1).join(" ")), delay + i * 90);
      call.timers.push(h);
    });
    delay += words.length * 90 + 200;
    call.timers.push(setTimeout(() => { addFinal(line.speaker, line.text); endTurn(line.speaker); }, delay));
  }
  call.timers.push(setTimeout(() => call.active && showBanner("Practice call finished. Press ⏹ End call to see the save step.", "info"), delay + 1500));
}

// Test ▸ Type a conversation
async function startTyped() {
  const answer = await askConsent(true);
  if (answer === "cancel") return;
  beginCall("typed", answer);
  if (answer === "no") return;
  setCallingUI(true);
  $("typeText").focus();
}

// Test ▸ Use an audio file: plays a recording and transcribes it as the client.
async function startAudioFile() {
  if (!settings.deepgramKey.trim()) {
    openSettings("Audio-file testing uses Deepgram, so add your Deepgram key first.");
    return;
  }
  const answer = await askConsent(true);
  if (answer === "cancel") return;
  $("audioFile").value = "";
  $("audioFile").onchange = () => {
    const file = $("audioFile").files[0];
    if (!file) return;
    beginCall("audio", answer);
    if (answer === "no") return;
    const player = $("audioPlayer");
    player.src = URL.createObjectURL(file);
    player.onplay = () => {
      const stream = player.captureStream();
      startTranscriber(stream, "client", "pillClient");
    };
    player.onended = () => call.active && showBanner("Audio file finished. Press ⏹ End call.", "info");
    player.play();
  };
  $("audioFile").click();
}

// ---------------------------------------------------------------------------
// Ending calls and saving
// ---------------------------------------------------------------------------
function stopEverything(showSummary = true) {
  if (!call.active) return;
  // Lock in anything still being spoken.
  for (const s of ["me", "client"]) endTurn(s);
  call.transcribers.forEach((t) => t.stop());
  call.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  call.timers.forEach(clearTimeout);
  const player = $("audioPlayer");
  if (!player.paused) player.pause();
  stopTimer();
  setPill("pillMe", "off");
  setPill("pillClient", "off");
  const durationMs = elapsed();
  call.active = false;
  setCallingUI(false);
  if (showSummary) showEndDialog(durationMs);
}

function buildTranscriptFile(durationMs) {
  const d = call.consentAt;
  const lines = [];
  lines.push(call.test ? "CALL COACH — PRACTICE TRANSCRIPT (TEST MODE)" : "CALL COACH — CALL TRANSCRIPT");
  lines.push(`Date: ${d.toLocaleString()}`);
  lines.push(`Length: ${clock(durationMs)}`);
  lines.push(`Recording consent: GIVEN (logged at ${d.toLocaleTimeString()})`);
  lines.push(`Consent line read: "${settings.consentText}"`);
  lines.push("");
  lines.push("=== OBJECTIONS DETECTED ===");
  if (call.objections.length === 0) lines.push("(none)");
  for (const o of call.objections) {
    lines.push(`[${clock(o.t)}] ${o.name} (${SOURCE_LABEL[o.source] || o.source})`);
    if (o.heard) lines.push(`   Client said: "${o.heard}"`);
    lines.push(`   Suggested: ${o.response}`);
  }
  lines.push("");
  lines.push("=== TRANSCRIPT ===");
  for (const l of call.lines) lines.push(`[${clock(l.t)}] ${l.speaker === "me" ? "ME" : "CLIENT"}: ${l.text}`);
  return lines.join("\n") + "\n";
}

function downloadTranscript(durationMs) {
  const d = call.consentAt;
  const pad = (n) => String(n).padStart(2, "0");
  const name =
    `${call.test ? "practice" : "call"}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_` +
    `${pad(d.getHours())}-${pad(d.getMinutes())}.txt`;
  const blob = new Blob([buildTranscriptFile(durationMs)], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return name;
}

function showEndDialog(durationMs) {
  const body = $("endBody");
  body.innerHTML = "";
  const p = (text, cls) => { const el = document.createElement("p"); el.textContent = text; if (cls) el.className = cls; body.appendChild(el); };
  const dl = $("endDownload");
  dl.hidden = true;

  if (call.mode === "manual" || !call.consent) {
    $("endTitle").textContent = "Call ended, nothing saved";
    p("Consent wasn't given, so nothing was recorded or saved.");
  } else {
    $("endTitle").textContent = `Call ended (${clock(durationMs)})`;
    p(`${call.lines.length} transcript lines, ${call.objections.length} objection pop-ups.`);
    if (call.lines.length === 0) {
      p("Nothing was transcribed, so there's nothing to save.", "muted");
    } else if (call.test) {
      p("This was a practice run, so it wasn't saved automatically.", "muted");
      dl.hidden = false;
      dl.onclick = () => { const n = downloadTranscript(durationMs); p(`Saved to your Downloads folder as ${n}`); dl.hidden = true; };
    } else {
      const n = downloadTranscript(durationMs);
      p(`Saved to your Downloads folder as ${n}`);
    }
    p("After-call summaries are coming in a later version.", "muted small");
  }
  $("endDlg").showModal();
}

// ---------------------------------------------------------------------------
// Settings dialog
// ---------------------------------------------------------------------------
function openSettings(message) {
  const form = $("settingsForm");
  for (const [k, v] of Object.entries(settings)) {
    const field = form.elements[k];
    if (!field) continue;
    if (field.type === "checkbox") field.checked = !!v;
    else field.value = v;
  }
  const msg = $("settingsMsg");
  msg.hidden = !message;
  msg.textContent = message || "";
  $("settingsDlg").returnValue = ""; // so pressing Esc never counts as "Save"
  $("settingsDlg").showModal();
}

$("settingsDlg").addEventListener("close", async () => {
  if ($("settingsDlg").returnValue !== "save") return;
  const form = $("settingsForm");
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    const field = form.elements[k];
    if (!field) continue;
    settings[k] = field.type === "checkbox" ? field.checked : field.value;
  }
  if (!settings.consentText.trim()) settings.consentText = DEFAULT_SETTINGS.consentText;
  saveSettings();
  applyTextSize();
  await loadLibrary();
  setPill("pillAi", call.active && aiOn() ? "on" : "off");
});

function applyTextSize() {
  document.body.classList.remove("size-large", "size-huge");
  if (settings.textSize !== "normal") document.body.classList.add("size-" + settings.textSize);
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------
$("startBtn").onclick = startLiveCall;
$("endBtn").onclick = () => stopEverything(true);
$("settingsBtn").onclick = () => openSettings();
$("cardClose").onclick = hideCard;
$("endClose").onclick = () => $("endDlg").close();
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) hideCard(); });

$("testBtn").onclick = (e) => { e.stopPropagation(); $("testMenu").hidden = !$("testMenu").hidden; };
document.addEventListener("click", () => ($("testMenu").hidden = true));
$("testMenu").addEventListener("click", (e) => {
  const kind = e.target.closest("button")?.dataset.test;
  $("testMenu").hidden = true;
  if (kind === "demo") startDemo();
  if (kind === "typed") startTyped();
  if (kind === "audio") startAudioFile();
});

$("typeBar").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("typeText").value.trim();
  if (!text || !call.active) return;
  commitLine($("typeSpeaker").value, text);
  $("typeText").value = "";
  // Flip speaker automatically so a back-and-forth is quick to type.
  $("typeSpeaker").value = $("typeSpeaker").value === "client" ? "me" : "client";
});

// Warn before closing the window mid-call (the transcript would be lost).
window.addEventListener("beforeunload", (e) => { if (call.active) { e.preventDefault(); e.returnValue = ""; } });

// ---------------------------------------------------------------------------
// Start up
// ---------------------------------------------------------------------------
applyTextSize();
loadLibrary();
if (!settings.deepgramKey) {
  showBanner("Welcome! Try 🧪 Test ▸ Play practice call first, no setup needed. For real calls, add your Deepgram key in ⚙️ Settings.", "info");
}
