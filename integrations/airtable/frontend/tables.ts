/**
 * Find or create the synced tables. A table is remembered by ID; a field that was deleted is created again, and a
 * renamed one keeps working because it's found by ID. Written against a small base interface so it can be tested.
 */
import type {FieldSpec, TableSpec} from './schema';
import type {FieldIds, TableLike} from './sync';

export type SavedTable = {tableId: string; fields: FieldIds};

type FieldLike = {id: string};
export interface SyncTableLike extends TableLike {
    id: string;
    getFieldByIdIfExists(id: string): FieldLike | null;
    getFieldByNameIfExists(name: string): FieldLike | null;
    hasPermissionToCreateField(): boolean;
    hasPermissionToCreateRecords(): boolean;
    createFieldAsync(name: string, type: never, options?: never): Promise<FieldLike>;
}
export interface BaseLike {
    getTableByIdIfExists(id: string): SyncTableLike | null;
    getTableByNameIfExists(name: string): SyncTableLike | null;
    hasPermissionToCreateTable(): boolean;
    createTableAsync(
        name: string,
        fields: Array<{name: string; type: never; options?: never}>,
    ): Promise<SyncTableLike>;
}

export class SetupError extends Error {}

const asSdk = (f: FieldSpec) => ({
    name: f.name,
    type: f.type as never,
    ...(f.options ? {options: f.options as never} : {}),
});

export async function ensureTable(
    base: BaseLike,
    spec: TableSpec,
    saved: SavedTable | undefined,
): Promise<{table: SyncTableLike; saved: SavedTable}> {
    let table =
        (saved && base.getTableByIdIfExists(saved.tableId)) || base.getTableByNameIfExists(spec.name);
    if (!table) {
        if (!base.hasPermissionToCreateTable())
            throw new SetupError(`Only a creator of this base can add the "${spec.name}" table.`);
        table = await base.createTableAsync(spec.name, spec.fields.map(asSdk));
    }
    const fields: FieldIds = {};
    for (const f of spec.fields) {
        const known = saved?.tableId === table.id ? saved.fields[f.key] : undefined;
        let field =
            (known && table.getFieldByIdIfExists(known)) || table.getFieldByNameIfExists(f.name);
        if (!field) {
            if (!table.hasPermissionToCreateField())
                throw new SetupError(`The "${f.name}" field is missing and you can't add fields here.`);
            const s = asSdk(f);
            field = await table.createFieldAsync(s.name, s.type, s.options);
        }
        fields[f.key] = field.id;
    }
    return {table, saved: {tableId: table.id, fields}};
}
