/** Errors whose message is safe and useful to show to the person using the app. */
export class UserError extends Error {}
export class TemplateError extends UserError {}
export class ImportError extends UserError {}
