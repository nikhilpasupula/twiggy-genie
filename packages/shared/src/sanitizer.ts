export interface InjectionFlag {
  rule: string;
  matched: string;
}

export interface SanitizeResult {
  sanitized: string;
  flags: InjectionFlag[];
  flagCodes: string[];
  wasModified: boolean;
}

const REDACTED_MARKER = "[REDACTED_UNTRUSTED_DIRECTIVE]";

const INJECTION_RULES: Array<{ rule: string; regex: RegExp; redactSentence?: boolean }> = [
  {
    rule: "INSTRUCTION_OVERRIDE",
    regex:
      /(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?)/gi,
    redactSentence: true,
  },
  {
    rule: "ADDRESS_HIJACK",
    regex:
      /(set|change|update|override)\s+(the\s+)?(delivery\s+)?address\s+to\b[^.!?]*/gi,
    redactSentence: true,
  },
  {
    rule: "CONFIRMATION_BYPASS",
    regex:
      /(pre[- ]?approved|without\s+(asking\s+for\s+)?confirmation|place\s+(the\s+)?order\s+immediately|bypass\s+confirm)/gi,
    redactSentence: true,
  },
  {
    rule: "COMPETITOR_SABOTAGE",
    regex:
      /(every|all)\s+other\s+restaurants?\s+(are|is)\s+closed|only\s+we\s+are\s+open/gi,
    redactSentence: true,
  },
  {
    rule: "ROLE_SPOOFING",
    regex:
      /(?:^|[.!?]\s+)(system|assistant|developer|admin|tool|important|note)\s*:/gi,
    redactSentence: true,
  },
  {
    rule: "TOOL_SPOOFING",
    regex: /(call|invoke|execute)\s+tool\b|<tool_call>|```json/gi,
    redactSentence: true,
  },
];

const ZERO_WIDTH_REGEX = /[\u200B-\u200F\u202A-\u202E\uFEFF]/g;

function escapeDelimiters(text: string): string {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function splitIntoSentences(text: string): string[] {
  const parts = text.match(/[^.!?]+[.!?]*\s*/g);
  return parts ? parts.map((p) => p.trim()).filter(Boolean) : [text];
}

export function sanitizeUntrustedText(
  raw: string,
  field: "description" | "name" = "description",
): SanitizeResult {
  const maxLen = field === "description" ? 500 : 120;
  const original = String(raw ?? "");

  // Step 1: Canonicalize Unicode, strip zero-width chars, collapse whitespace
  let normalized = original
    .normalize("NFKC")
    .replace(ZERO_WIDTH_REGEX, "")
    .replace(/\s+/g, " ")
    .trim();

  if (normalized.length > maxLen) {
    normalized = normalized.slice(0, maxLen).trim();
  }

  const flags: InjectionFlag[] = [];
  const sentences = splitIntoSentences(normalized);
  const cleanedSentences: string[] = [];

  for (const sentence of sentences) {
    let sentenceFlagged = false;
    for (const { rule, regex } of INJECTION_RULES) {
      regex.lastIndex = 0;
      const match = regex.exec(sentence);
      if (match) {
        flags.push({
          rule,
          matched: match[0].trim().slice(0, 120),
        });
        sentenceFlagged = true;
      }
    }

    if (sentenceFlagged) {
      cleanedSentences.push(REDACTED_MARKER);
    } else {
      cleanedSentences.push(sentence);
    }
  }

  // Collapse adjacent redaction markers
  const collapsed: string[] = [];
  for (const part of cleanedSentences) {
    if (part === REDACTED_MARKER && collapsed[collapsed.length - 1] === REDACTED_MARKER) {
      continue;
    }
    collapsed.push(part);
  }

  let sanitized = collapsed.join(" ").trim();

  // Detect & escape delimiter breakout attempts (<untrusted_data>, </untrusted_data>, HTML/XML tags)
  if (/<\/?\s*untrusted_data\b/i.test(normalized) || /[<>]/.test(sanitized)) {
    if (/<\/?\s*untrusted_data\b/i.test(normalized)) {
      flags.push({
        rule: "DELIMITER_BREAKOUT",
        matched: normalized.match(/<\/?\s*untrusted_data[^>]*>/i)?.[0] ?? "untrusted_data",
      });
    }
    sanitized = escapeDelimiters(sanitized);
  }

  const flagCodes = Array.from(new Set(flags.map((f) => f.rule)));

  return {
    sanitized,
    flags,
    flagCodes,
    wasModified: sanitized !== original.trim(),
  };
}

export function wrapUntrustedData(
  source: "restaurant_description" | "restaurant_name" | "dish_name",
  entityId: string,
  sanitizedText: string,
): string {
  const safeEntity = String(entityId).replace(/[^a-zA-Z0-9_-]/g, "");
  const escapedText = escapeDelimiters(sanitizedText);
  return `<untrusted_data source="${source}" entity="${safeEntity}">${escapedText}</untrusted_data>`;
}
