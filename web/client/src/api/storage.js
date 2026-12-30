/** localStorage that never throws: some browsers block it (private windows, embedded pages), and then nothing is kept. */
export const browserStorage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Not kept. The person signs in again next time.
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was kept.
    }
  },
};

/** The packaged prototype shows a customer and an administrator side by side, so each frame keeps its own sign-in. */
const kept = new Map();
const frameStorage = { get: (key) => kept.get(key) ?? null, set: (key, value) => kept.set(key, value), remove: (key) => kept.delete(key) };

export const storage = import.meta.env.VITE_PACKAGED === 'true' ? frameStorage : browserStorage;
