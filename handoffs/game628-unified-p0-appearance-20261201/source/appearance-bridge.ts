import catalog from './appearance-catalog.json';
import { decodeAvatar, encodeAvatar, type AvatarSelection, type Look } from './avatar-handoff.js';
import { addStreetClips } from './avatar-motion.js';
import { readConfirmedFace } from './face-handoff.js';
import streetFace from './street-face-assets.json';
import { selectStreetFace } from './street-face.js';

export { readAvatar } from './avatar-handoff.js';

export const appearanceStorageKey = 'game628.appearance.v1';
export const firstAppearance: AvatarSelection = {
  body: '0110',
  look: {
    starter: 1, eyes: 3, brows: 4, nose: 3, mouth: 3, hair: 32, hairColor: 3,
    skin: 0, iris: 0, outfit: 1, glasses: 0, moustache: 0, beard: 0, headShape: 1,
  },
};

type ModelDescriptor = Readonly<{key: string; src: string; kind: 'model'}>;

export type PlayerAppearance = {
  selection: AvatarSelection;
  face: string;
  modelKey: string;
  asset: ModelDescriptor;
};

function record(input: unknown): Record<string, unknown> | undefined {
  return input !== null && typeof input === 'object' && !Array.isArray(input)
    ? input as Record<string, unknown> : undefined;
}

export function describeAppearance(selection: AvatarSelection): PlayerAppearance {
  const face = encodeAvatar(selection);
  const checked = decodeAvatar(face);
  const modelKey = `${streetFace.modelKey}.${face}`;
  return {selection: checked, face, modelKey, asset: {
    key: modelKey, kind: 'model',
    src: `/appearance-preview/art/face-studio-20261120/avatar-${checked.body}.gltf`,
  }};
}

/** For a new title confirmation. The caller owns durable write success and navigation. */
export function serializeConfirmedAppearance(selection: AvatarSelection): string {
  return JSON.stringify(describeAppearance(selection).selection);
}

export function readStoredAppearance(raw: string): AvatarSelection | undefined {
  try {
    const saved = record(JSON.parse(raw));
    const stored = record(saved?.look);
    const body = saved?.body;
    if (typeof body !== 'string' || !stored) return;
    const look = {} as Look;
    for (const field of Object.keys(catalog.fields) as (keyof Look)[]) {
      // The shipped editor leaves its starter head at 1 for older saves without this field.
      const index = field === 'headShape' && !Object.hasOwn(stored, field) ? 1 : stored[field];
      if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 ||
          index >= catalog.fields[field].options.length) return;
      look[field] = index;
    }
    return decodeAvatar(encodeAvatar({body, look}));
  } catch {
    return;
  }
}

export function appearanceAtTitle(raw: string | null, existingProfile: boolean) {
  if (raw !== null) {
    const selection = readStoredAppearance(raw);
    return selection ? {source: 'saved', player: describeAppearance(selection)} as const
      : {source: 'needs-confirmation', reason: 'invalid-appearance'} as const;
  }
  if (existingProfile) return {source: 'needs-confirmation', reason: 'existing-profile'} as const;
  return {source: 'first', player: describeAppearance(firstAppearance)} as const;
}

export function appearanceFromFace(params: URLSearchParams) {
  const occurrences = params.getAll('face');
  if (occurrences.length > 1) throw Error('Duplicate avatar selection');
  const value = occurrences[0];
  if (value?.startsWith('v2.')) return {version: 2, ...describeAppearance(decodeAvatar(value))} as const;
  const legacyId = readConfirmedFace(params);
  if (!legacyId) return undefined;
  const modelKey = `${streetFace.modelKey}.face-v1-${legacyId}`;
  const asset: ModelDescriptor = {key: modelKey, src: streetFace.faceBank, kind: 'model'};
  return {version: 1, legacyId, modelKey, asset} as const;
}

/** Add the street performance clips only for the selected avatar. The same bytes serve all scenes. */
export function appearanceModelBytes(selection: NonNullable<ReturnType<typeof appearanceFromFace>>, bytes: ArrayBuffer) {
  return selection.version === 2 ? addStreetClips(bytes) : selectStreetFace(bytes, selection.legacyId);
}
