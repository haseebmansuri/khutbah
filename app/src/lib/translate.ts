// Translates one line of khutbah speech that is not a Qur'an verse. In the
// published web app this asks Claude through the page's `sample` capability;
// elsewhere it uses the khutbah server when one is configured. Returns null
// when no translator is reachable, and the app shows the Arabic only.

type Sample = ((input: string, opts?: { modelTier?: string }) => Promise<{ text: string }>) | null;
type ClaudeGlobal = { use?: (name: string) => Promise<unknown> };

let sampler: Promise<Sample> | null = null;

function getSampler(): Promise<Sample> {
  const claude = (globalThis as { claude?: ClaudeGlobal }).claude;
  if (!claude?.use) return Promise.resolve(null);
  sampler ??= claude.use('sample').then((s) => (s as Sample) ?? null, () => null);
  return sampler;
}

export async function translatorAvailable() {
  return (await getSampler()) !== null;
}

export async function translateLine(text: string, languageName: string, context: string[] = [], from = 'Arabic'): Promise<string | null> {
  const sample = await getSampler();
  if (!sample) return null;
  const prompt = [
    `You translate a Friday khutbah (Islamic sermon) live for a listener in India, like an interpreter.`,
    `Translate the ${from} line below into ${languageName}. It comes from speech recognition, so it may lack punctuation and have slips: use the previous lines to understand it and fix obvious slips silently. A line can be cut mid-sentence; translate what is there naturally.`,
    `Keep Islamic terms the listener knows (Allah, Jannah, taqwa, salah, ﷺ). Do not add commentary, notes or quotes. Reply with the translation only.`,
    context.length ? `Previous lines, for context only:\n${context.slice(-4).join('\n')}` : '',
    `Line:\n${text}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  try {
    const r = await sample(prompt, { modelTier: 'quick' });
    return r.text.trim() || null;
  } catch {
    return null;
  }
}

/**
 * A short tafseer-style explanation of one khutbah line: what it means, the
 * Qur'an or hadith it draws on, and what it asks of the listener.
 */
export async function explainLine(text: string, languageName: string, context: string[] = [], from = 'Arabic'): Promise<string | null> {
  const sample = await getSampler();
  if (!sample) return null;
  const prompt = [
    `A listener in India is following a Friday khutbah and asked what this line means. Explain it in ${languageName}, in plain everyday words, in at most 120 words.`,
    `Cover: what the line means; if it quotes or draws on a Qur'an verse or a well-known hadith, name it (surah and ayah number, or the hadith collection) only when you are sure; and the lesson for the listener.`,
    `Follow mainstream Sunni scholarship (Ibn Kathir, al-Mukhtasar). If you are unsure of a reference, leave it out rather than guess. No headings or markdown.`,
    context.length ? `Earlier lines of the khutbah:\n${context.slice(-4).join('\n')}` : '',
    `Line (${from}, from speech recognition):\n${text}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  try {
    const r = await sample(prompt, { modelTier: 'default' });
    return r.text.trim() || null;
  } catch {
    return null;
  }
}
