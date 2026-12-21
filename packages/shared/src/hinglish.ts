/**
 * Lightweight Hinglish query normalization for search & discovery.
 * Maps common Hinglish food terms to canonical English search keywords while keeping the original terms.
 */
const HINGLISH_SYNONYMS: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\b(meetha|mithai|sweet\s*dish|kuch\s+meetha)\b/i, canonical: "dessert" },
  { pattern: /\b(chawal)\b/i, canonical: "rice" },
  { pattern: /\b(roti|naan)\b/i, canonical: "paratha" },
  { pattern: /\b(sabzi|curry|gravy)\b/i, canonical: "curry" },
  { pattern: /\b(nashta|subah\s+ka\s+khana)\b/i, canonical: "breakfast" },
  { pattern: /\b(dopahar\s+ka\s+khana)\b/i, canonical: "lunch" },
  { pattern: /\b(raat\s+ka\s+khana)\b/i, canonical: "dinner" },
  { pattern: /\b(machli|jhinga)\b/i, canonical: "seafood" },
  { pattern: /\b(anda|ande)\b/i, canonical: "egg" },
  { pattern: /\b(murgh)\b/i, canonical: "chicken" },
  { pattern: /\b(chaat|chatpata|snacks?)\b/i, canonical: "chaat" },
  { pattern: /\b(teekha|mirchi|masaledar)\b/i, canonical: "spicy" },
  { pattern: /\b(halka|light\s+khana)\b/i, canonical: "healthy" },
  { pattern: /\b(biriyani|briyani)\b/i, canonical: "biryani" },
];

const HINGLISH_MARKERS =
  /\b(mujhe|mujhko|chahiye|batao|dikhao|mangwa|mangwao|order\s+kar|kuch|meetha|mithai|teekha|halka|bina|nahi|yaar|bhai|kitna|jaldi|sasta|accha|badhiya|nashta|raat|dopahar|subah|saath|aur|mera|mere|meri|khana|khaana|khila|do|karo|karna|hoga)\b/i;

export function detectHinglish(text: string): boolean {
  return HINGLISH_MARKERS.test(text);
}

export function expandHinglishQuery(query: string): { raw: string; terms: string[]; isHinglish: boolean } {
  const raw = query.trim();
  const isHinglish = detectHinglish(raw);
  const terms = new Set<string>();

  if (raw) {
    terms.add(raw.toLowerCase());
  }
  for (const { pattern, canonical } of HINGLISH_SYNONYMS) {
    if (pattern.test(raw)) {
      terms.add(canonical);
    }
  }
  return { raw, terms: Array.from(terms), isHinglish };
}
