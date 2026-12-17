// Stand-in for @airtable/blocks/base/ui so the real extension renders outside Airtable for screenshots: an in-memory
// base (the same fake the tests use) and globalConfig. Every component and string is the extension's own.
import {useEffect, useReducer} from 'react';
import {FakeBase, FakeTable} from '../test/fakes';

const base = new FakeBase();
const ideas = new FakeTable('Content ideas', [
    {name: 'Topic', type: 'singleLineText'},
    {name: 'Owner', type: 'singleLineText'},
]);
for (const t of ['ai visibility report', 'chatgpt seo checklist', 'local seo for dentists', 'ai overviews tracking'])
    ideas.records.push({id: `rec${t.length}${t[0]}`, cells: {[ideas.fields[0]!.id]: t}});
base.tables.push(ideas);

const store: Record<string, unknown> = JSON.parse(
    new URLSearchParams(location.hash.slice(1)).get('config') ?? '{}',
);
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());
const globalConfig = {
    get: (k: string) => store[k],
    hasPermissionToSet: () => true,
    setAsync: async (k: string, v: unknown) => {
        store[k] = v;
        changed();
    },
    setPathsAsync: async (list: Array<{path: string[]; value: unknown}>) => {
        for (const u of list) store[u.path[0]!] = u.value;
        changed();
    },
};

export const useBase = () => base;
export const useSession = () => ({});
export const useSettingsButton = () => undefined;
export const useGlobalConfig = () => {
    const [, tick] = useReducer((n: number) => n + 1, 0);
    useEffect(() => {
        listeners.add(tick);
        return () => void listeners.delete(tick);
    }, []);
    return globalConfig;
};
export const initializeBlock = () => undefined;
