/**
 * Phase 1 does not read secrets. Later phases call requireSecret so a missing
 * value stops the job instead of silently using a different key.
 */
export function requireSecret(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(
      `Missing secret ${name}. KidRecall will not fall back to another key. Set it in the host's encrypted environment.`,
    );
  }
  return value;
}
