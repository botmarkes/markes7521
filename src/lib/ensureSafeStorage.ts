function createMemoryStorage(): Storage {
  const store = new Map<string, string>();

  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function ensureSafeStorage(storageName: "localStorage" | "sessionStorage") {
  if (typeof window === "undefined") return null;

  try {
    const storage = window[storageName];
    const testKey = `__creativebox_${storageName}_test__`;
    storage.setItem(testKey, "1");
    storage.removeItem(testKey);
    return storage;
  } catch {
    const fallbackStorage = createMemoryStorage();

    Object.defineProperty(window, storageName, {
      configurable: true,
      enumerable: true,
      value: fallbackStorage,
    });

    return fallbackStorage;
  }
}

ensureSafeStorage("localStorage");
ensureSafeStorage("sessionStorage");