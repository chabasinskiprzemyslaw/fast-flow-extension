const FS_KEYWORDS = new Set([
  'let','in','match','with','function','fun','if','then','else','for','while','do','done',
  'open','module','namespace','type','member','and','rec','mutable','use','new','of','return',
  'yield','try','finally','exception','static','inherit','override','inline','as','when'
]);

export function extractCalleesPoC(source: string, selfName: string, cap: number): string[] {
  // Very rough: words with dots or camel-case; avoid keywords and the function's own name
  const idRegex = /\b([A-Z][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*|[a-z_][A-Za-z0-9_]*)\b/g;
  const hits = new Set<string>();
  const lowerSelf = selfName.toLowerCase();

  let m: RegExpExecArray | null;
  while ((m = idRegex.exec(source))) {
    const id = m[1];
    const bare = id.split('.').pop() || id;

    if (FS_KEYWORDS.has(id)) continue;
    if (bare.toLowerCase() === lowerSelf) continue; // skip self
    // simple heuristic: prefer things that look like calls (followed by '(' or used in pipeline)
    const nextChunk = source.slice(m.index, m.index + 60);
    if (!/[\(]|[\|\>]/.test(nextChunk)) continue;

    hits.add(id);
    if (hits.size >= cap) break;
  }

  return [...hits];
}
