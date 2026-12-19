const PREFIX = 'cc.';

function read(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    /* storage unavailable (private mode etc.) — ignore */
  }
}

export function getBest(bodyId: string): number {
  const v = Number(read(`best.${bodyId}`));
  return Number.isFinite(v) ? v : 0;
}

/** Saves the score if it beats the stored best. Returns true when it is a new best. */
export function submitScore(bodyId: string, score: number): boolean {
  if (score > getBest(bodyId)) {
    write(`best.${bodyId}`, String(score));
    return true;
  }
  return false;
}

export function isMuted(): boolean {
  return read('muted') === '1';
}

export function setMuted(muted: boolean): void {
  write('muted', muted ? '1' : '0');
}

export function hasSeenHelp(): boolean {
  return read('seenHelp') === '1';
}

export function markHelpSeen(): void {
  write('seenHelp', '1');
}
