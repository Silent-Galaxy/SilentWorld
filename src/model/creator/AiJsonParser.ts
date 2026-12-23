export interface AiJsonParseResult {
  readonly parsed?: unknown;
  readonly syntaxError?: string;
  readonly aiFixPrompt?: string;
}

function extractCandidateJson(raw: string): string {
  const trimmed = raw.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const src = fence ? fence[1].trim() : trimmed;
  const first = src.indexOf('{');
  const last = src.lastIndexOf('}');
  if (first >= 0 && last > first) return src.slice(first, last + 1);
  return src;
}

function stripTrailingCommas(json: string): string {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === ',') {
      let j = i + 1;
      while (j < json.length && /\s/.test(json[j])) j++;
      if (j < json.length && (json[j] === '}' || json[j] === ']')) continue;
    }
    out += ch;
  }
  return out;
}

function offsetToLineCol(text: string, offset: number): { line: number; col: number } {
  const safe = Math.max(0, Math.min(text.length, offset));
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < safe; i++) {
    if (text.charCodeAt(i) === 10) { line++; lastNl = i; }
  }
  return { line, col: safe - lastNl };
}

export function parseAiJsonWithDiagnostics(raw: string): AiJsonParseResult {
  const candidate = extractCandidateJson(raw);
  if (!candidate.startsWith('{')) {
    return {
      syntaxError: 'JSON باید با { شروع شود (بلاک معتبر پیدا نشد)',
      aiFixPrompt: 'FIX_SYNTAX: No JSON object `{...}` found. Output ONLY one valid compact JSON block.'
    };
  }
  try {
    return { parsed: JSON.parse(candidate) };
  } catch (firstErr) {
    const cleaned = stripTrailingCommas(candidate);
    try {
      return { parsed: JSON.parse(cleaned) };
    } catch {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      let pos = 0;
      const posM = msg.match(/position\s+(\d+)/i);
      if (posM) {
        pos = Number(posM[1]);
      } else {
        const lcM = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
        if (lcM) {
          const targetLine = Number(lcM[1]);
          const targetCol = Number(lcM[2]);
          let curLine = 1;
          for (let i = 0; i < candidate.length && curLine < targetLine; i++) {
            if (candidate.charCodeAt(i) === 10) curLine++;
            pos = i + 1;
          }
          pos = Math.min(candidate.length, pos + Math.max(0, targetCol - 1));
        }
      }
      const { line, col } = offsetToLineCol(candidate, pos);
      const s = Math.max(0, pos - 36);
      const e = Math.min(candidate.length, pos + 44);
      const snippet = `${candidate.slice(s, pos)}>>><<<${candidate.slice(pos, e)}`.replace(/\s+/g, ' ');
      return {
        syntaxError: `خط ${line}، ستون ${col} (کاراکتر ${pos}): ${msg}`,
        aiFixPrompt: `FIX_JSON_SYNTAX at line ${line} col ${col}: ${msg}\nSnippet: \`${snippet}\`\nReply ONLY with valid JSON fixing this error.`
      };
    }
  }
}