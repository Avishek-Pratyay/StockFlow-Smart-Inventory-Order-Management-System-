/** Toast messages, modal forms and confirmation dialogs. */
import { AppError } from '../core/utils.js';
import { html, setHtml } from './dom.js';

export function toast(message, type = 'success') {
  const item = document.createElement('div');
  item.className = `toast toast-${type}`;
  if (type === 'error') item.setAttribute('role', 'alert');
  item.textContent = message;
  document.getElementById('toasts').append(item);
  setTimeout(() => item.remove(), type === 'error' ? 6000 : 3500);
}

export function showError(error) {
  if (!(error instanceof AppError)) console.error(error);
  toast(error instanceof AppError ? error.message : 'Something went wrong. Please try again.', 'error');
}

/** Run an action; show success or error message. */
export function attempt(action, successMessage) {
  try {
    action();
    if (successMessage) toast(successMessage);
    return true;
  } catch (error) {
    showError(error);
    return false;
  }
}

export function openDialog(title, body) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', title);
  setHtml(dialog, html`<h2>${title}</h2>${body}`);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) dialog.close();
  });
  dialog.showModal();
  return dialog;
}

/** A modal form. `onSubmit(values, form)` throws AppError to keep the dialog open. */
export function openForm({ title, fields, submitLabel, onSubmit }) {
  const dialog = openDialog(title, html`
    <form novalidate>
      <p class="form-error" role="alert" hidden></p>
      ${fields}
      <div class="dialog-actions">
        <button type="button" class="btn" data-close>Close</button>
        <button type="submit" class="btn btn-primary">${submitLabel}</button>
      </div>
    </form>`);
  const form = dialog.querySelector('form');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const banner = form.querySelector('.form-error');
    banner.hidden = true;
    form.querySelectorAll('.field-error').forEach((node) => node.remove());
    form.querySelectorAll('[aria-invalid]').forEach((node) => node.removeAttribute('aria-invalid'));
    try {
      onSubmit(Object.fromEntries(new FormData(form)), form);
      dialog.close();
    } catch (error) {
      if (!(error instanceof AppError)) console.error(error);
      banner.textContent = error instanceof AppError ? error.message : 'Something went wrong.';
      banner.hidden = false;
      for (const [name, message] of Object.entries(error.fields ?? {})) {
        const input = form.elements[name];
        if (!input) continue;
        input.setAttribute('aria-invalid', 'true');
        const note = document.createElement('p');
        note.className = 'error field-error';
        note.textContent = message;
        input.after(note);
      }
      form.querySelector('[aria-invalid]')?.focus();
    }
  });
  return dialog;
}

export const field = (name, label, value = '', attrs = html`type="text"`, className = '') => html`
  <div class="${className}">
    <label for="f-${name}">${label}</label>
    <input id="f-${name}" name="${name}" value="${value}" ${attrs}>
  </div>`;

/** @returns {Promise<boolean>} true only if the user pressed the confirm button */
export function confirmAction({ title, message, confirmLabel }) {
  return new Promise((resolve) => {
    const dialog = openDialog(title, html`
      <p>${message}</p>
      <div class="dialog-actions">
        <button type="button" class="btn" data-close autofocus>Keep as is</button>
        <button type="button" class="btn btn-danger" data-confirm>${confirmLabel}</button>
      </div>`);
    let confirmed = false;
    dialog.querySelector('[data-confirm]').addEventListener('click', () => {
      confirmed = true;
      dialog.close();
    });
    dialog.addEventListener('close', () => resolve(confirmed));
  });
}
