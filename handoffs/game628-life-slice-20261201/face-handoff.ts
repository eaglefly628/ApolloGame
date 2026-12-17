// Title face-studio v1 uses eyes / brows / nose / mouth, three choices each.
export const faceParameter = 'face';
export const faceParts = ['eyes', 'brows', 'nose', 'mouth'] as const;

export function isFaceId(value: string): boolean {
  return /^[0-2]{4}$/.test(value);
}

export function readConfirmedFace(params: URLSearchParams): string | undefined {
  const value = params.get(faceParameter);
  if (value === null) return undefined;
  const id = value.slice(3);
  if (!value.startsWith('v1.') || !isFaceId(id) || params.getAll(faceParameter).length !== 1) {
    throw new Error('Invalid Game 628 face selection');
  }
  return id;
}
