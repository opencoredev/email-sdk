import type { EmailAdapter, EmailMessage } from "../types.js";

// A custom adapter can copy a built-in's name and capabilities or override validate.
// Only the original validator has a read-only path over the client's snapshot.
export const snapshotValidators = new WeakMap<
  NonNullable<EmailAdapter["validate"]>,
  (message: EmailMessage) => void
>();
