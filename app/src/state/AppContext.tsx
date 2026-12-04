import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createRepos, setIdGenerator, type Farm, type Profile, type Repos } from '@data';
import { DB_NAME, migrate } from '@db';
import { randomUUID } from 'expo-crypto';
import { openExpoDb } from '@/db/expoDb';

interface AppState {
  repos: Repos;
  profile: Profile;
  farms: Farm[];
  activeFarm: Farm | null;
  setActiveFarm: (id: string) => Promise<void>;
  /** Re-reads farms + profile; call after creating/archiving farms or editing the profile. */
  refresh: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside <AppProvider>');
  return v;
};

export function AppProvider({ children, fallback, onError }: {
  children: React.ReactNode; fallback: React.ReactNode; onError: (msg: string) => React.ReactNode;
}) {
  const [repos, setRepos] = useState<Repos | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (r: Repos) => {
    const [p, f] = await Promise.all([r.profile.get(), r.farms.list()]);
    // Self-heal: active farm missing/archived -> first active farm.
    if (!f.find((x) => x.id === p.activeFarmId) && f[0]) {
      await r.profile.setActiveFarm(f[0].id);
      p.activeFarmId = f[0].id;
    }
    setProfile(p); setFarms(f);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        setIdGenerator(() => randomUUID());
        const db = await openExpoDb(DB_NAME);
        await migrate(db);
        const r = createRepos(db);
        await load(r);
        setRepos(r);
      } catch (e: any) { setErr(e?.message ?? String(e)); }
    })();
  }, [load]);

  const value = useMemo<AppState | null>(() => {
    if (!repos || !profile) return null;
    return {
      repos, profile, farms,
      activeFarm: farms.find((f) => f.id === profile.activeFarmId) ?? null,
      setActiveFarm: async (id) => { await repos.profile.setActiveFarm(id); await load(repos); },
      refresh: () => load(repos),
    };
  }, [repos, profile, farms, load]);

  if (err) return <>{onError(err)}</>;
  if (!value) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
