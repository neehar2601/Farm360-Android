import type { Db } from './db';
import { AppError, newId, nowIso, requireText, requirePositive } from './util';

export type AreaUnit = 'acres' | 'hectares';

export interface Profile {
  name: string; phone: string | null; email: string | null; village: string | null;
  language: string; pinSet: boolean; biometricLock: boolean; activeFarmId: string | null;
}
export interface Farm {
  id: string; name: string; location: string; totalArea: number | null; areaUnit: AreaUnit;
  isActive: boolean; deletedAt: string | null; deletionReason: string | null; createdAt: string;
}
export interface FarmInput { name: string; location: string; totalArea?: number | null; areaUnit?: AreaUnit }

const mapFarm = (r: any): Farm => ({
  id: r.id, name: r.name, location: r.location, totalArea: r.total_area, areaUnit: r.area_unit,
  isActive: !!r.is_active, deletedAt: r.deleted_at, deletionReason: r.deletion_reason, createdAt: r.created_at,
});

export const profileRepo = (db: Db) => ({
  async get(): Promise<Profile> {
    const r = await db.get<any>('SELECT * FROM profile WHERE id = 1');
    if (!r) throw new AppError('Profile missing', 'NOT_FOUND');
    return {
      name: r.name, phone: r.phone, email: r.email, village: r.village, language: r.language,
      pinSet: !!r.pin_hash, biometricLock: !!r.biometric_lock, activeFarmId: r.active_farm_id,
    };
  },
  async update(p: { name?: string; phone?: string | null; email?: string | null; village?: string | null; language?: string }) {
    const cur = await this.get();
    await db.run(
      `UPDATE profile SET name=?, phone=?, email=?, village=?, language=?, updated_at=? WHERE id=1`,
      [
        p.name !== undefined ? p.name.trim() : cur.name,
        p.phone !== undefined ? p.phone : cur.phone,
        p.email !== undefined ? p.email : cur.email,
        p.village !== undefined ? p.village : cur.village,
        p.language ?? cur.language,
        nowIso(),
      ],
    );
  },
  async getPinHash(): Promise<string | null> {
    return (await db.get<any>('SELECT pin_hash FROM profile WHERE id = 1'))?.pin_hash ?? null;
  },
  async setPinHash(hash: string | null) {
    await db.run('UPDATE profile SET pin_hash=?, updated_at=? WHERE id=1', [hash, nowIso()]);
    if (!hash) await db.run('UPDATE profile SET biometric_lock=0 WHERE id=1');
  },
  async setBiometric(on: boolean) {
    await db.run('UPDATE profile SET biometric_lock=?, updated_at=? WHERE id=1', [on ? 1 : 0, nowIso()]);
  },
  async setActiveFarm(farmId: string | null) {
    await db.run('UPDATE profile SET active_farm_id=?, updated_at=? WHERE id=1', [farmId, nowIso()]);
  },
});

export const farmsRepo = (db: Db) => ({
  async list(includeArchived = false): Promise<Farm[]> {
    const rows = await db.all(
      `SELECT * FROM farms ${includeArchived ? '' : 'WHERE is_active = 1'} ORDER BY is_active DESC, created_at ASC`,
    );
    return rows.map(mapFarm);
  },
  async get(id: string): Promise<Farm> {
    const r = await db.get('SELECT * FROM farms WHERE id = ?', [id]);
    if (!r) throw new AppError('Farm not found', 'NOT_FOUND');
    return mapFarm(r);
  },
  async create(input: FarmInput): Promise<Farm> {
    const name = requireText(input.name, 'Farm name');
    const location = requireText(input.location, 'Location');
    const area = input.totalArea == null ? null : requirePositive(input.totalArea, 'Total area');
    const id = newId(); const ts = nowIso();
    await db.run(
      `INSERT INTO farms (id,name,location,total_area,area_unit,created_at,updated_at) VALUES (?,?,?,?,?,?,?)`,
      [id, name, location, area, input.areaUnit ?? 'acres', ts, ts],
    );
    const prof = await profileRepo(db).get();
    if (!prof.activeFarmId) await profileRepo(db).setActiveFarm(id);
    return this.get(id);
  },
  async update(id: string, input: FarmInput): Promise<Farm> {
    const farm = await this.get(id);
    if (!farm.isActive) throw new AppError('Archived farms cannot be edited', 'FARM_DELETED');
    const area = input.totalArea == null ? null : requirePositive(input.totalArea, 'Total area');
    await db.run(
      `UPDATE farms SET name=?, location=?, total_area=?, area_unit=?, updated_at=? WHERE id=?`,
      [requireText(input.name, 'Farm name'), requireText(input.location, 'Location'), area, input.areaUnit ?? farm.areaUnit, nowIso(), id],
    );
    return this.get(id);
  },
  async archive(id: string, reason = 'user_archived') {
    await this.get(id);
    await db.run(`UPDATE farms SET is_active=0, deleted_at=?, deletion_reason=?, updated_at=? WHERE id=?`, [nowIso(), reason, nowIso(), id]);
    const prof = await profileRepo(db).get();
    if (prof.activeFarmId === id) {
      const next = (await this.list())[0];
      await profileRepo(db).setActiveFarm(next?.id ?? null);
    }
  },
  async restore(id: string) {
    await this.get(id);
    await db.run(`UPDATE farms SET is_active=1, deleted_at=NULL, deletion_reason=NULL, updated_at=? WHERE id=?`, [nowIso(), id]);
  },
});
