/**
 * Safe HTML templating: every interpolated value is escaped unless it was itself
 * produced by `html`, so user input can never inject markup.
 */
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);

function render(value) {
  if (Array.isArray(value)) return value.map(render).join('');
  if (value instanceof SafeHtml) return value.value;
  if (value === null || value === undefined || value === false) return '';
  return escapeHtml(value);
}

export const html = (strings, ...values) =>
  new SafeHtml(strings.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ''), ''));

export const setHtml = (element, content) => { element.innerHTML = render(content); };
