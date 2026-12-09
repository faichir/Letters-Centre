import type { LetterKind, Overview, StepId } from '../types';

/** `base` is the API prefix of the chosen letter type, e.g. /api/invitation. */
export interface StepProps { data: Overview; refresh: () => Promise<void>; go: (s: StepId) => void; query: string; kind: LetterKind; base: string }
