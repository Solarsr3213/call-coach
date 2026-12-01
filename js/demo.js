// demo.js — a pretend phone call used by Test Mode ▸ "Play practice call".
// Edit or add lines to practice other situations. "me" = you, "client" = client.
// `wait` is how many seconds to pause before the line appears.

export const DEMO_CALL = [
  { speaker: "me", wait: 1, text: "Hi, is this Margaret? This is Jordan, I'm a licensed agent calling about the final expense information you requested." },
  { speaker: "client", wait: 3, text: "Oh, yes, I think I filled something out. How did you get my number again?" },
  { speaker: "me", wait: 4, text: "You sent in a request card about final expense coverage. Do you remember that?" },
  { speaker: "client", wait: 3, text: "Yes, I do. Okay." },
  { speaker: "me", wait: 3, text: "Great. Who would you want to be the beneficiary on a policy like this?" },
  { speaker: "client", wait: 3, text: "Probably my daughter, Lisa." },
  { speaker: "me", wait: 3, text: "Wonderful. I just have a few health questions. Have you been diagnosed with heart disease or cancer in the last two years?" },
  { speaker: "client", wait: 3, text: "No, nothing like that." },
  { speaker: "me", wait: 4, text: "Good news, it looks like you'd qualify for the plan we talked about." },
  { speaker: "client", wait: 3, text: "Well, I don't know. Honestly I'm on a fixed income, I'm not sure I can afford it." },
  { speaker: "me", wait: 6, text: "I understand. What monthly amount would feel comfortable for you?" },
  { speaker: "client", wait: 3, text: "Maybe forty dollars a month. But I really need to talk to my daughter first." },
  { speaker: "me", wait: 6, text: "That makes sense. Is Lisa around to hop on the line?" },
  { speaker: "client", wait: 3, text: "No, she's at work. Can you just send me something in the mail?" },
  { speaker: "me", wait: 6, text: "I can do that. Let's set a time to call back when Lisa's home too." },
  { speaker: "client", wait: 3, text: "Okay. And I don't give my bank information over the phone, just so you know." },
  { speaker: "me", wait: 6, text: "That's completely fair, we can talk about payment options when we call back. How's Thursday at six?" },
  { speaker: "client", wait: 3, text: "Thursday at six works." },
];
