// library.js — reads the rebuttal library (rebuttals.md + your private scripts)
// and finds objections in what the client says by matching trigger phrases.
// This part is free and instant: no internet, no AI.

// Turn text into a simple form so "Can't!" and "cant" match the same way.
export function normalize(text) {
  return " " + text
    .toLowerCase()
    .replace(/[’'`]/g, "")          // can't -> cant
    .replace(/[^a-z0-9\s]/g, " ")    // drop punctuation
    .replace(/\s+/g, " ")
    .trim() + " ";
}

// Parse the markdown format described at the top of rebuttals.md.
// `source` is "private", "agency", or "general" and decides priority.
export function parseLibrary(markdown, defaultSource = "general") {
  const entries = [];
  // Remove HTML comments (used for the commented-out example) and code blocks.
  const cleaned = markdown
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/```[\s\S]*?```/g, "");

  let source = defaultSource;
  let current = null;

  for (const rawLine of cleaned.split("\n")) {
    const line = rawLine.trim();

    // Top-level "# " headings switch between the agency and general sections.
    if (/^#\s/.test(line)) {
      if (/agency/i.test(line)) source = defaultSource === "private" ? "private" : "agency";
      else if (/general/i.test(line)) source = defaultSource === "private" ? "private" : "general";
      current = null;
      continue;
    }

    // "## " starts a new objection.
    if (/^##\s/.test(line)) {
      current = { name: line.replace(/^##\s+/, ""), triggers: [], response: "", tip: "", check: "", source };
      entries.push(current);
      continue;
    }

    if (!current) continue;
    const m = line.match(/^(triggers|response|tip|check)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "triggers") {
      current.triggers.push(...value.split(",").map((t) => normalize(t).trim()).filter(Boolean));
    } else if (!current[key]) {
      current[key] = value;
    }
  }

  // Only keep entries that can actually be shown.
  return entries.filter((e) => e.response);
}

const PRIORITY = { private: 3, agency: 2, general: 1 };

// Find the best-matching objection in a piece of client speech.
// Returns the entry (plus the phrase that matched) or null.
export function findObjection(text, entries) {
  const said = normalize(text);
  let best = null;
  for (const entry of entries) {
    for (const trigger of entry.triggers) {
      if (!said.includes(" " + trigger + " ")) continue;
      // Prefer your own scripts first, then longer (more specific) phrases.
      const score = PRIORITY[entry.source] * 1000 + trigger.length;
      if (!best || score > best.score) best = { entry, trigger, score };
    }
  }
  return best ? { ...best.entry, matched: best.trigger } : null;
}

// A plain-text copy of the library for the AI to read.
export function libraryAsText(entries) {
  const label = { private: "MY PRIVATE SCRIPTS", agency: "MY AGENCY'S SCRIPTS", general: "GENERAL" };
  return entries
    .map((e) =>
      [
        `[${label[e.source]}] ${e.name}`,
        `Response: ${e.response}`,
        e.tip && `Tip: ${e.tip}`,
        e.check && `Check: ${e.check}`,
      ].filter(Boolean).join("\n")
    )
    .join("\n\n");
}
