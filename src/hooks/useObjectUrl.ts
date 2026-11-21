import { useSyncExternalStore } from 'react';

class ObjectUrlStore {
  private url = '';
  private readonly listeners = new Set<() => void>();
  private readonly file: File;

  constructor(file: File) {
    this.file = file;
  }

  getSnapshot = () => this.url;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (!this.url) {
      this.url = URL.createObjectURL(this.file);
      this.listeners.forEach((notify) => notify());
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.url) {
        URL.revokeObjectURL(this.url);
        this.url = '';
      }
    };
  };
}

const stores = new WeakMap<File, ObjectUrlStore>();
const emptySnapshot = () => '';
const emptySubscribe = () => () => {};

export function useObjectUrl(file: File | null) {
  let store: ObjectUrlStore | undefined;
  if (file) {
    store = stores.get(file);
    if (!store) {
      store = new ObjectUrlStore(file);
      stores.set(file, store);
    }
  }

  return useSyncExternalStore(
    store?.subscribe ?? emptySubscribe,
    store?.getSnapshot ?? emptySnapshot,
    emptySnapshot,
  );
}
