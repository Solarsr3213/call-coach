// ai.js — OPTIONAL. Asks Claude to spot objections and tailor a response.
// Only used when you add a Claude API key and turn on AI mode in Settings.
// Without it, the app still works using the free phrase matching in library.js.

const SDK_URL = "https://esm.sh/@anthropic-ai/sdk@1.16.0";
const MODEL = "claude-haiku-5-5"; // Claude's fastest model, so suggestions arrive in ~1-2 s

let client = null;
let clientKey = null;

async function getClient(apiKey) {
  if (client && clientKey === apiKey) return client;
  const { default: Anthropic } = await import(SDK_URL);
  // This app runs only in YOUR browser with YOUR key, so browser use is OK here.
  client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  clientKey = apiKey;
  return client;
}

function systemPrompt(libraryText) {
  return `You are a real-time coach for a licensed final expense life insurance agent who is on a live phone call. You read the latest thing the CLIENT said and decide whether it is an objection or hesitation the agent should respond to.

If it is, write a short response the agent can say out loud right now.

RULES (follow every one):
- Use the agent's playbook below first. Scripts marked MY PRIVATE SCRIPTS come first, then MY AGENCY'S SCRIPTS, then GENERAL. Reword them lightly to fit what the client actually said, but keep their meaning.
- Response: 1 to 3 short sentences, written the way a warm, plain-spoken person talks on the phone. No jargon, no lists.
- Be honest and compliant. Never state or invent prices, premiums, benefit amounts, approval odds, waiting periods, carrier names, or guarantees. Never say coverage is "guaranteed" unless the playbook says so.
- No pressure tactics: no false urgency, no fear-mongering, no guilt, no "this offer expires", no talking past a clear no.
- If the client asks to stop being called, be removed from a list, or clearly refuses, the response must politely honor that, and the tip must say to add them to the do-not-call list.
- If accuracy depends on something you cannot know (carrier rules, the client's health, prices, state law), put what the agent should verify in "check_this". Otherwise leave "check_this" empty.
- Tip: one short line on tone or the best next question.
- If the latest client line is NOT an objection (small talk, answering a question, agreeing), set objection_detected to false and leave the other text fields empty.

THE AGENT'S PLAYBOOK:
${libraryText}`;
}

const SCHEMA = {
  type: "object",
  properties: {
    objection_detected: { type: "boolean" },
    objection_name: { type: "string", description: "Short label, e.g. 'Can't afford it'" },
    response: { type: "string" },
    tip: { type: "string" },
    check_this: { type: "string" },
    used_playbook: { type: "boolean", description: "true if based on a playbook entry" },
  },
  required: ["objection_detected", "objection_name", "response", "tip", "check_this", "used_playbook"],
  additionalProperties: false,
};

/**
 * Ask Claude about the latest client line.
 * @param {string} apiKey
 * @param {string} libraryText   the playbook as plain text
 * @param {Array<{speaker:string,text:string}>} recentLines  last few transcript lines
 * @param {string} latestClientLine
 * @returns {Promise<object|null>}  parsed result, or null if no objection
 */
export async function askCoach(apiKey, libraryText, recentLines, latestClientLine) {
  const anthropic = await getClient(apiKey);
  const transcript = recentLines
    .map((l) => `${l.speaker === "me" ? "AGENT" : "CLIENT"}: ${l.text}`)
    .join("\n");

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 600,
    // Speed matters more than deep reasoning here.
    thinking: { type: "disabled" },
    output_config: {
      effort: "low",
      format: { type: "json_schema", schema: SCHEMA },
    },
    // The playbook is the same every time, so cache it to save cost and time.
    system: [{ type: "text", text: systemPrompt(libraryText), cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: `Recent conversation:\n${transcript}\n\nLatest CLIENT line: "${latestClientLine}"`,
      },
    ],
  });

  if (response.stop_reason === "refusal") return null;
  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) return null;
  const result = JSON.parse(textBlock.text);
  return result.objection_detected && result.response ? result : null;
}
