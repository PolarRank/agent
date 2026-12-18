import type {useGlobalConfig} from '@airtable/blocks/base/ui';
import type {Site} from './api';
import type {SavedTable} from './tables';

type Config = Pick<ReturnType<typeof useGlobalConfig>, 'get' | 'setPathsAsync' | 'setAsync'>;
type Saved = {keywords?: SavedTable; articles?: SavedTable};

// Airtable syncs globalConfig to collaborators. Keep credentials out of this interface.
export function sharedSettings(config: Config) {
    return {
        siteId: (config.get('siteId') as string | undefined) ?? '',
        siteName: (config.get('siteName') as string | undefined) ?? '',
        saved: (config.get('tables') as Saved | undefined) ?? {},
        lastSync: (config.get('lastSync') as string | undefined) ?? null,
        saveSite: (site: Site) => config.setPathsAsync([
            {path: ['siteId'], value: site.id},
            {path: ['siteName'], value: site.name || site.url},
        ]),
        saveTables: (tables: Saved) => config.setAsync('tables', tables),
        setLastSync: (iso: string) => config.setAsync('lastSync', iso),
    };
}
