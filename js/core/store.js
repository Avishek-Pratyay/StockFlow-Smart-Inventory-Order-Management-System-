/**
 * Persistence layer. The whole application state lives under ONE LocalStorage key,
 * so a multi-part change (order + stock + history + log) is saved all together or not at all.
 */
import { AppError } from './utils.js';

export const STORAGE_KEY = 'stockflow:data';

export const emptyState = () => ({
  products: [],
  orders: [],
  movements: [],
  activities: [],
  nextOrderNumber: 1001,
});

export function createStore(storage) {
  const listeners = new Set();

  /** Always reads from storage, so changes made in another tab are never overwritten. */
  function read() {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return emptyState();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new AppError('Saved data is corrupted and cannot be read.');
    }
    const lists = ['products', 'orders', 'movements', 'activities'];
    if (!data || !lists.every((key) => Array.isArray(data[key]))) {
      throw new AppError('Saved data has an unexpected format.');
    }
    return data;
  }

  function write(state) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      throw new AppError('Could not save. Browser storage may be full or blocked.');
    }
    listeners.forEach((listener) => listener());
  }

  /**
   * Run `mutate` on a fresh copy of the state. If it throws, nothing is saved.
   * @returns whatever `mutate` returns
   */
  function transaction(mutate) {
    const draft = read();
    const result = mutate(draft);
    write(draft);
    return result;
  }

  return {
    read,
    transaction,
    replace: write,
    isEmptyStorage: () => storage.getItem(STORAGE_KEY) === null,
    subscribe: (listener) => listeners.add(listener),
  };
}
