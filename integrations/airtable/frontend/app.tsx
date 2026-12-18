import {useBase, useGlobalConfig, useSession, useSettingsButton} from '@airtable/blocks/base/ui';
import {useCallback, useEffect, useState} from 'react';
import type {Site} from './api';
import {ApiError, PolarRank} from './api';
import {ARTICLES, KEYWORDS} from './schema';
import {sharedSettings} from './settings';
import type {BaseLike} from './tables';
import {ensureTable} from './tables';
import {keywordsFromCells, syncArticles, syncKeywords} from './sync';

export const KEYS_URL = 'https://polarrank.ai/app/settings';
/** Text-like fields a keyword can come from. */
const TEXT_TYPES = new Set([
    'singleLineText',
    'multilineText',
    'richText',
    'singleSelect',
    'formula',
    'rollup',
    'lookup',
    'multipleLookupValues',
]);

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function App() {
    const config = useGlobalConfig();
    const {currentUser} = useSession();
    if (!config.hasPermissionToSet()) {
        return (
            <div className="pr-page">
                <h1 className="pr-title">Polar Rank</h1>
                <p className="pr-text">You need edit access to this base to connect Polar Rank.</p>
            </div>
        );
    }
    // Discard both the active key and any unfinished input on an Airtable account change.
    return <Connection key={currentUser?.id} {...sharedSettings(config)} />;
}

function Connection({saveSite, ...settings}: ReturnType<typeof sharedSettings>) {
    const base = useBase();
    const [connection, setConnection] = useState<{key: string; siteId: string} | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    useSettingsButton(() => setSettingsOpen(open => !open));

    // A collaborator can change the shared website while this session is open.
    const apiKey = connection?.siteId === settings.siteId ? connection.key : '';

    if (settingsOpen || !apiKey) {
        return (
            <Settings
                initialKey={apiKey}
                initialSite={settings.siteId}
                onSave={async (key, site) => {
                    await saveSite(site);
                    setConnection({key, siteId: site.id});
                    setSettingsOpen(false);
                }}
                onCancel={apiKey ? () => setSettingsOpen(false) : undefined}
            />
        );
    }

    return <Main api={new PolarRank(apiKey)} base={base} {...settings} />;
}

function Settings(props: {
    initialKey: string;
    initialSite: string;
    onSave: (key: string, site: Site) => Promise<void>;
    onCancel?: () => void;
}) {
    const [key, setKey] = useState(props.initialKey);
    const [sites, setSites] = useState<Site[] | null>(null);
    const [site, setSite] = useState(props.initialSite);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        setBusy(true);
        setError(null);
        try {
            const list = await new PolarRank(key.trim()).sites();
            if (!list.length) throw new Error('This key has no website yet. Add one in Polar Rank first.');
            setSites(list);
            setSite(list.some(s => s.id === site) ? site : list[0].id);
        } catch (e) {
            setSites(null);
            setError(message(e));
        } finally {
            setBusy(false);
        }
    };

    const save = async () => {
        const chosen = sites?.find(s => s.id === site);
        if (!chosen) return;
        setBusy(true);
        try {
            await props.onSave(key.trim(), chosen);
        } catch (e) {
            setError(message(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="pr-page">
            <h1 className="pr-title">Connect Polar Rank</h1>
            <p className="pr-text">
                Create a key in Polar Rank under Settings → API keys. Choose Read only to sync or Write
                to send keywords too.{' '}
                <a href={KEYS_URL} target="_blank" rel="noopener noreferrer">
                    Open Polar Rank settings
                </a>
            </p>
            <p className="pr-note">
                Your key covers the whole Polar Rank workspace. This extension keeps it in memory for
                this session. Enter it again after a reload. Base collaborators can see the selected
                website and synced records. Revoke any key saved by an earlier version.
            </p>
            <label className="pr-label" htmlFor="pr-key">
                API key
            </label>
            <input
                id="pr-key"
                type="password"
                className="pr-input"
                value={key}
                disabled={busy}
                onChange={e => {
                    setKey(e.target.value);
                    setSites(null);
                    setError(null);
                }}
                placeholder="rp_live_..."
                autoComplete="off"
                spellCheck={false}
            />
            <div className="pr-row">
                <button className="pr-button" disabled={busy || !key.trim()} onClick={load}>
                    {sites ? 'Reload websites' : 'Check key'}
                </button>
                {props.onCancel ? (
                    <button className="pr-button pr-secondary" onClick={props.onCancel}>
                        Cancel
                    </button>
                ) : null}
            </div>
            {error ? (
                <p className="pr-error" role="alert">
                    {error}
                </p>
            ) : null}
            {sites ? (
                <>
                    <label className="pr-label" htmlFor="pr-site">
                        Website
                    </label>
                    <select
                        id="pr-site"
                        className="pr-input"
                        value={site}
                        onChange={e => setSite(e.target.value)}
                    >
                        {sites.map(s => (
                            <option key={s.id} value={s.id}>
                                {s.name || s.url}
                            </option>
                        ))}
                    </select>
                    <button className="pr-button pr-primary" disabled={busy} onClick={save}>
                        Save
                    </button>
                </>
            ) : null}
        </div>
    );
}

type MainProps = Omit<ReturnType<typeof sharedSettings>, 'saveSite'> & {
    api: PolarRank;
    base: ReturnType<typeof useBase>;
};

function Main(p: MainProps) {
    const [busy, setBusy] = useState<'sync' | 'send' | null>(null);
    const [status, setStatus] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const sync = useCallback(async () => {
        setBusy('sync');
        setError(null);
        setStatus(null);
        try {
            const base = p.base as unknown as BaseLike;
            const k = await ensureTable(base, KEYWORDS, p.saved.keywords);
            const a = await ensureTable(base, ARTICLES, p.saved.articles);
            await p.saveTables({keywords: k.saved, articles: a.saved});
            for (const t of [k.table, a.table]) {
                if (!t.hasPermissionToCreateRecords())
                    throw new Error('You need editor access to this base to sync.');
            }
            const kw = await syncKeywords(p.api, p.siteId, k.table, k.saved.fields);
            const ar = await syncArticles(p.api, p.siteId, a.table, a.saved.fields);
            await p.setLastSync(new Date().toISOString());
            setStatus(
                `Keywords: ${kw.created} new, ${kw.updated} updated. Articles: ${ar.created} new, ${ar.updated} updated.` +
                    (ar.pendingUrls ? ` ${ar.pendingUrls} published URLs come in on the next sync.` : ''),
            );
        } catch (e) {
            setError(e instanceof ApiError && e.status === 401 ? 'Polar Rank refused the API key. Open settings to paste a new one.' : message(e));
        } finally {
            setBusy(null);
        }
    }, [p]);

    return (
        <div className="pr-page">
            <h1 className="pr-title">Polar Rank</h1>
            {p.siteName ? <p className="pr-note">Website: {p.siteName}</p> : null}
            <section className="pr-card">
                <h2 className="pr-subtitle">Keywords and articles</h2>
                <p className="pr-text">
                    Brings every keyword and article for this website into the &ldquo;{KEYWORDS.name}&rdquo; and
                    &ldquo;{ARTICLES.name}&rdquo; tables, with status, dates and URLs. Rows you add stay untouched.
                </p>
                <button className="pr-button pr-primary" disabled={busy !== null} onClick={sync}>
                    {busy === 'sync' ? 'Syncing…' : 'Sync now'}
                </button>
                {p.lastSync ? (
                    <p className="pr-note">Last synced {new Date(p.lastSync).toLocaleString()}</p>
                ) : null}
            </section>
            <SendKeywords
                api={p.api}
                siteId={p.siteId}
                base={p.base}
                busy={busy}
                setBusy={setBusy}
                setStatus={setStatus}
                setError={setError}
            />
            {status ? (
                <p className="pr-success" role="status">
                    {status}
                </p>
            ) : null}
            {error ? (
                <p className="pr-error" role="alert">
                    {error}
                </p>
            ) : null}
        </div>
    );
}

function SendKeywords(p: {
    api: PolarRank;
    siteId: string;
    base: ReturnType<typeof useBase>;
    busy: 'sync' | 'send' | null;
    setBusy: (b: 'sync' | 'send' | null) => void;
    setStatus: (s: string | null) => void;
    setError: (s: string | null) => void;
}) {
    const tables = p.base.tables.filter(t => t.name !== KEYWORDS.name && t.name !== ARTICLES.name);
    const [tableId, setTableId] = useState<string>(tables[0]?.id ?? '');
    const table = p.base.getTableByIdIfExists(tableId);
    const fields = (table?.fields ?? []).filter(f => TEXT_TYPES.has(f.type));
    const [fieldId, setFieldId] = useState<string>('');
    const field = table?.getFieldByIdIfExists(fieldId) ?? null;

    useEffect(() => {
        if (!field && fields[0]) setFieldId(fields[0].id);
    }, [field, fields]);

    const send = async () => {
        if (!table || !field) return;
        p.setBusy('send');
        p.setError(null);
        p.setStatus(null);
        try {
            const q = await table.selectRecordsAsync({fields: [field.id]});
            const keywords = keywordsFromCells(q.records.map(r => r.getCellValueAsString(field.id)));
            q.unloadData();
            if (!keywords.length) throw new Error(`"${field.name}" has no keywords to send.`);
            const added = await p.api.addKeywords(p.siteId, keywords);
            p.setStatus(
                `Sent ${keywords.length} keywords. Polar Rank added ${added} new; ${keywords.length - added} were already there or skipped.`,
            );
        } catch (e) {
            p.setError(message(e));
        } finally {
            p.setBusy(null);
        }
    };

    return (
        <section className="pr-card">
            <h2 className="pr-subtitle">Send keywords to Polar Rank</h2>
            <p className="pr-text">
                Every value in the column you pick (one per cell, or one per line) goes to this website&rsquo;s
                keyword ideas. Keywords it already has are skipped.
            </p>
            {tables.length === 0 ? (
                <p className="pr-note">Add a table with your keywords first.</p>
            ) : (
                <>
                    <label className="pr-label" htmlFor="pr-table">
                        Table
                    </label>
                    <select
                        id="pr-table"
                        className="pr-input"
                        value={tableId}
                        onChange={e => {
                            setTableId(e.target.value);
                            setFieldId('');
                        }}
                    >
                        {tables.map(t => (
                            <option key={t.id} value={t.id}>
                                {t.name}
                            </option>
                        ))}
                    </select>
                    <label className="pr-label" htmlFor="pr-field">
                        Column
                    </label>
                    <select
                        id="pr-field"
                        className="pr-input"
                        value={field?.id ?? ''}
                        onChange={e => setFieldId(e.target.value)}
                    >
                        {fields.map(f => (
                            <option key={f.id} value={f.id}>
                                {f.name}
                            </option>
                        ))}
                    </select>
                    <button className="pr-button pr-primary" disabled={p.busy !== null || !field} onClick={send}>
                        {p.busy === 'send' ? 'Sending…' : 'Send keywords'}
                    </button>
                </>
            )}
        </section>
    );
}
