# Call Coach

A small dark-mode window you keep next to your dialer during final expense calls.

- 🎧 **Live transcript** of you ("ME") and the client ("CLIENT"), each labeled correctly.
- 💬 **Objection pop-ups.** When the client says something like "I can't afford it" or "send me
  something in the mail," a big card pops up with a short thing you can say, plus a tip.
- ✅ **Recording-consent step** at the start of every call. If the client says no, the app doesn't
  listen and doesn't save anything.
- 💾 **Saves the transcript** (with consent logged) to your Downloads folder when the call ends.
- 🧪 **Test mode** so you can practice without a real call.

Coming later: call-stage tracker and checklist, and an after-call summary.

---

## How it works (the short version)

Call Coach is a web page that runs in **Google Chrome**. There's nothing to install on your Mac.

1. Your **microphone** gives the app *your* voice.
2. Chrome can **share the sound of another tab**. You share your dialer tab, which gives the app the
   *client's* voice. (No BlackHole or other audio drivers needed, because your dialer is in a browser.)
3. Both voices go to **Deepgram**, a speech-to-text service, which sends back the words within about
   a second.
4. The app checks what the client said against your **rebuttal library** (`rebuttals.md`) and pops up
   the matching response. This part is free and instant.
5. *Optional:* turn on **AI mode** and Claude reads the conversation and tailors the response.

> 💡 **Wear headphones on calls**, even cheap wired earbuds. If the client's voice comes out of your
> laptop speakers, your mic picks it up too and the app will label it as you. A wired USB headset is
> the best choice. Bluetooth headsets drop to low-quality audio when the mic is on.

---

## Costs

| Part | Cost |
|---|---|
| The app itself, test mode, phrase-matching pop-ups | Free |
| Deepgram speech-to-text | New accounts get **$200 of free credit, no card needed**. A call uses two streams (you + client), so roughly $0.60–$0.90 per hour of calls. The credit should last a few months of daily calling. Check current prices at deepgram.com/pricing. |
| AI mode (Claude), optional | Not free, but very cheap with the Haiku model, likely pennies a day. You need to add a few dollars of credit at console.anthropic.com. Leave it off until you want it. |

---

## One-time setup

### Step 1: Get a free Deepgram key (5 minutes)

1. Go to **deepgram.com** and click **Sign up** (free, no credit card).
2. In the Deepgram console, open **API Keys** and click **Create a New API Key**.
3. Give it a name like `call-coach`. Permission level **Member** is fine.
4. Copy the key and keep the tab open, because Deepgram only shows it once.

### Step 2: Put the app online with GitHub Pages (free)

This gives the app a web address like `https://YOUR-USERNAME.github.io/call-coach/`.

1. Once these files are in your GitHub repository, open the repository on github.com.
2. Click **Settings** → **Pages** (left side).
3. Under **Build and deployment**, set **Source** to *Deploy from a branch*, pick the **main** branch
   and the **/ (root)** folder, then click **Save**.
4. Wait about a minute and refresh. GitHub shows your site's address at the top of that page.

> ⚠️ GitHub Pages on a free account only works with **public** repositories, which means anyone could
> read the code and `rebuttals.md`. That's fine because **your keys are never in the files** (see
> below). Keep private agency scripts in the app's Settings instead of in `rebuttals.md`.
> As a student, you may qualify for the free **GitHub Student Developer Pack**
> (education.github.com), which allows Pages from a *private* repository.

### Step 3: Open the app and add your key

1. Open your Pages address in **Chrome**.
2. Click **⚙️** (Settings), paste your Deepgram key, and click **Save**.
3. To keep it as its own small window: drag the tab out of Chrome, shrink it to a narrow strip, and
   put it next to your dialer. Or, in Chrome's **⋮** menu, look for **Install page as app** (or
   **Create shortcut** with "Open as window" checked). The menu wording changes between Chrome versions.

#### About API keys (why there's no `.env` file)

A `.env` file is how programs that run on a server keep keys. This app has no server. It runs
entirely in your browser, so keys are typed into **Settings** and saved **only in Chrome on your
computer**. They are never written into your GitHub files. If you use another computer, enter
them there too. To remove them, clear the fields in Settings and save.

---

## Using it on a real call

1. Open your dialer tab and Call Coach (both in Chrome).
2. When the client picks up, click **📞 Start call**.
3. **Read the consent line** on screen to the client.
   - They agree → click **✅ Client agreed**.
   - They say no → click **❌ Client said no**. The app won't listen or save anything. You can still tap
     the **objection buttons** to look up a rebuttal yourself.
4. Chrome asks what to share. Choose the **Chrome Tab** option, click your **dialer tab**, make sure
   **"Also share tab audio" is ON**, and click **Share**.
5. The first time, Chrome also asks to use your **microphone**. Click **Allow**.
6. The **Me** and **Client** lights turn green and the transcript starts.
7. When an objection comes up, glance at the card. Press **Esc** or **✕** to dismiss it.
8. Click **⏹ End call** when you hang up. The transcript is saved to your **Downloads** folder as
   `call-DATE_TIME.txt`.

---

## Test mode (no call needed)

Click **🧪 Test**:

- **▶ Play practice call** plays a pretend call with several objections. No keys or internet costs.
- **⌨️ Type a conversation**: type lines as the client or yourself and press Enter (it switches
  speaker automatically). Great for checking your own scripts.
- **🎵 Use an audio file**: play a recording (MP3, WAV, M4A) and it's transcribed as the client. This one
  needs your Deepgram key and uses a little credit.

Practice runs aren't saved automatically, but you can click **⬇ Download transcript** at the end.

---

## Editing your rebuttals

Open **`rebuttals.md`** (on github.com, click the file, then the ✏️ pencil icon). Each objection looks like:

```
## Can't afford it
Triggers: cant afford, too expensive, fixed income
Response: What you'd say, 1 to 3 sentences, the way you talk.
Tip: A tone tip or what to ask next.
Check: (optional) Something to verify before saying it.
```

- **Triggers** are the phrases that set it off, separated by commas.
- Paste your agency's scripts in the **MY AGENCY'S SCRIPTS** section. Those are used first.
- **Private scripts**: paste them into ⚙️ Settings → "My private scripts" (same format). They stay in
  your browser only and win over everything else.
- After editing on GitHub, wait a minute and refresh the app.
- If the app missed an objection, add the client's actual wording as a new trigger.

---

## AI mode (optional)

1. Create an account at **console.anthropic.com**, add a few dollars of credit, and create an API key.
2. In ⚙️ Settings, paste it in **Claude API key** and tick **Use AI suggestions**.

With AI on, every client sentence is also sent to Claude (the fast Haiku model). It uses your library
first and rewords the response to fit what the client actually said. It's told to:

- never make up prices, benefits, waiting periods, approval odds, or guarantees,
- never use pressure tactics,
- add a **⚠️ Check this** note whenever something needs verifying,
- respect "stop calling" requests.

The phrase-matching card still shows instantly. The AI version replaces it about 1–2 seconds later
(marked **AI**).

---

## Recording consent and privacy

- Consent laws differ by state. Many states require **everyone** on the call to agree. The default
  consent line is a starting point. **Ask your agency for the exact wording you must use** and paste it in Settings.
- If consent isn't given, the app doesn't send any audio anywhere and saves nothing.
- During a call, audio goes to Deepgram (and text to Anthropic if AI mode is on). Clients often share
  health information, so **check with your agency that using these services is allowed.**
- Transcripts are only saved on your computer, in your Downloads folder.
- If a client asks to stop being called, honor it and add them to your do-not-call list.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "No audio came from that tab" | Start again. In the share pop-up, pick **Chrome Tab**, select the dialer, and turn ON **Also share tab audio**. |
| Client light never turns green | The dialer must be a **Chrome tab** (not a separate app or a different browser). |
| My voice shows up as CLIENT, or the client's as ME | Wear headphones so the client's voice doesn't leak into your mic. |
| "Couldn't connect to Deepgram" | Re-paste your Deepgram key in Settings and check that your free credit isn't used up. |
| Mic blocked | Click the icon at the left of Chrome's address bar → allow Microphone → reload. |
| An objection didn't pop up | Add the client's wording to that objection's **Triggers**, or tap the objection button. |
| "Couldn't load rebuttals.md" | You opened `index.html` by double-clicking. Use the GitHub Pages address instead. |

Works on **Windows** too: same steps, in Chrome or Edge.

---

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The page layout |
| `css/style.css` | Colors and sizes (dark mode, big text) |
| `js/app.js` | The main logic: buttons, consent, transcript, pop-ups, saving |
| `js/transcriber.js` | Sends audio to Deepgram and gets words back |
| `js/library.js` | Reads `rebuttals.md` and matches objections |
| `js/ai.js` | Optional Claude AI suggestions |
| `js/demo.js` | The pretend call used by Test mode |
| `rebuttals.md` | **Your rebuttal library. Edit this!** |
