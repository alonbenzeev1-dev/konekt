/**
 * A stand-in for Supabase Realtime in demo mode: nothing connects, but the recording script can push events
 * (`window.__demoEmit('connection_requests', 'UPDATE', row)`) to the same handlers the live app registers.
 */
interface Filter { event?: string; table?: string }
type Handler = (payload: { new: unknown }) => void;
interface Entry { filter: Filter; cb: Handler }

const registry = new Set<Entry>();

export interface DemoChannel {
  entries: Entry[];
  on: (type: string, filter: Filter, cb: Handler) => DemoChannel;
  subscribe: (cb?: (status: string) => void) => DemoChannel;
  send: () => Promise<string>;
}

export function demoChannel(): DemoChannel {
  const ch: DemoChannel = {
    entries: [],
    on(_type, filter, cb) {
      const e = { filter, cb };
      ch.entries.push(e);
      registry.add(e);
      return ch;
    },
    subscribe(cb) {
      cb?.('SUBSCRIBED');
      return ch;
    },
    send: () => Promise.resolve('ok'),
  };
  return ch;
}

export function demoRemoveChannel(ch: DemoChannel): Promise<string> {
  for (const e of ch.entries) registry.delete(e);
  return Promise.resolve('ok');
}

export function demoEmit(table: string, event: string, row: unknown) {
  for (const e of [...registry]) if (e.filter.table === table && e.filter.event === event) e.cb({ new: row });
}
