const MAX_HASHES = 48;
let appliedHashes: string[] = [];

export function computeAiJsonHash(parsed: unknown): string {
  const canon = JSON.stringify(parsed);
  let h = 2166136261;
  for (let i = 0; i < canon.length; i++) {
    h ^= canon.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h${(h >>> 0).toString(36)}_${canon.length}`;
}

export function hasAppliedAiHash(hash: string): boolean {
  return appliedHashes.includes(hash);
}

export function recordAppliedAiHash(hash: string): void {
  if (appliedHashes.includes(hash)) return;
  appliedHashes.push(hash);
  if (appliedHashes.length > MAX_HASHES) appliedHashes.shift();
}

export function clearAppliedAiHashes(): void {
  appliedHashes = [];
}

export function serializeAppliedAiHashes(): string[] | undefined {
  return appliedHashes.length > 0 ? [...appliedHashes] : undefined;
}

export function deserializeAppliedAiHashes(list?: readonly string[]): void {
  appliedHashes = Array.isArray(list) ? list.filter((x) => typeof x === 'string').slice(-MAX_HASHES) : [];
}