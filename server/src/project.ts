import { appointmentEngine, invitationEngine, reservationEngine, type Engine, type LetterKind } from './core/engines.js';
import { createStore, type Store } from './store.js';

/** A letter type = its own storage + the rules for its template and spreadsheet. */
export interface Project { kind: LetterKind; store: Store; engine: Engine }

export const projects: Record<LetterKind, Project> = {
  appointment: { kind: 'appointment', store: createStore('appointment'), engine: appointmentEngine },
  invitation: { kind: 'invitation', store: createStore('invitation'), engine: invitationEngine },
  reservation: { kind: 'reservation', store: createStore('reservation'), engine: reservationEngine },
};
