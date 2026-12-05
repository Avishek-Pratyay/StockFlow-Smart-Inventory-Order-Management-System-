/** Small pure helpers shared by services and views. */

export class AppError extends Error {
  /** @param {string} message  @param {Object<string,string>} [fields] per-field messages */
  constructor(message, fields = {}) {
    super(message);
    this.name = 'AppError';
    this.fields = fields;
  }
}

export const uid = (prefix) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/* Money is added in whole cents to avoid floating point drift (0.1 + 0.2). */
export const toCents = (amount) => Math.round(Number(amount) * 100);
export const fromCents = (cents) => cents / 100;

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatMoney = (amount) => money.format(amount);

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
export const formatDate = (iso) => dateTime.format(new Date(iso));
