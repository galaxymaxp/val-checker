import { config } from './config';
import { loadTiers, loadWeapons, type SkinSummary } from './catalog';
import { requireSupabase } from './supabase';

const PAGE_SIZE = 1_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RiotAccount {
  readonly authStatus: string;
  readonly id: string;
  readonly name: string;
  readonly region: string | null;
}

export class SignInRequiredError extends Error {
  constructor() {
    super('Please sign in again.');
    this.name = 'SignInRequiredError';
  }
}

/**
 * The website lists Riot accounts: riot_connections is service-role only.
 * The response holds names and ids, never Riot session material.
 */
export async function loadRiotAccounts(): Promise<readonly RiotAccount[]> {
  if (!config) throw new Error('VAL Checker is not configured.');

  const { data } = await requireSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new SignInRequiredError();

  const response = await fetch(`${config.websiteUrl}/api/mobile/riot-accounts`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });

  if (response.status === 401) throw new SignInRequiredError();
  if (!response.ok) throw new Error('Your Riot accounts could not be loaded.');

  const body = (await response.json()) as { accounts?: unknown };
  if (!Array.isArray(body.accounts)) {
    throw new Error('Your Riot accounts could not be loaded.');
  }

  return body.accounts.filter(
    (account): account is RiotAccount =>
      typeof account === 'object' &&
      account !== null &&
      typeof (account as RiotAccount).id === 'string' &&
      UUID.test((account as RiotAccount).id) &&
      typeof (account as RiotAccount).name === 'string',
  );
}

export async function loadWatchedSkinUuids(connectionId: string): Promise<ReadonlySet<string>> {
  const uuids = new Set<string>();

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await requireSupabase()
      .from('watchlist')
      .select('skin_uuid')
      .eq('connection_id', connectionId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw new Error('Your watchlist could not be loaded.');

    const page = (data ?? []) as { skin_uuid: string }[];
    for (const row of page) uuids.add(row.skin_uuid);
    if (page.length < PAGE_SIZE) return uuids;
  }
}

interface WatchedJoinRow {
  created_at: string;
  skins: {
    content_tier_uuid: string | null;
    display_icon: string | null;
    display_name: string;
    full_render: string | null;
    skin_uuid: string;
    weapon_uuid: string | null;
  } | null;
}

export interface WatchedSkin extends SkinSummary {
  readonly weaponUuid: string | null;
}

/** The watched skins of one weapon. */
export interface WeaponSection {
  readonly key: string;
  readonly skins: readonly SkinSummary[];
  readonly title: string;
}

/** The watched skins of one Riot account, newest first. */
export async function loadWatchedSkins(connectionId: string): Promise<readonly WatchedSkin[]> {
  const [{ data, error }, tiers] = await Promise.all([
    requireSupabase()
      .from('watchlist')
      .select(
        'created_at, skins!inner(skin_uuid, display_name, display_icon, full_render, content_tier_uuid, weapon_uuid)',
      )
      .eq('connection_id', connectionId)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE),
    loadTiers(),
  ]);

  if (error) throw new Error('Your watchlist could not be loaded.');

  return ((data ?? []) as unknown as WatchedJoinRow[]).flatMap((row) =>
    row.skins
      ? [
          {
            displayIcon: row.skins.display_icon,
            displayName: row.skins.display_name,
            fullRender: row.skins.full_render,
            skinUuid: row.skins.skin_uuid,
            tier: row.skins.content_tier_uuid
              ? (tiers.get(row.skins.content_tier_uuid) ?? null)
              : null,
            weaponUuid: row.skins.weapon_uuid,
          },
        ]
      : [],
  );
}

/**
 * The watched skins grouped by weapon, in Collection's order (sidearms, SMGs,
 * rifles, and so on), each weapon's skins by name. The cards still show the
 * watched skins' own art. A skin whose weapon isn't in the catalog goes last.
 */
export async function loadWatchedSkinsByWeapon(
  connectionId: string,
): Promise<readonly WeaponSection[]> {
  const [skins, weapons] = await Promise.all([loadWatchedSkins(connectionId), loadWeapons()]);

  const byWeapon = new Map<string, WatchedSkin[]>();
  for (const skin of skins) {
    const key = skin.weaponUuid ?? 'other';
    const list = byWeapon.get(key);
    if (list) list.push(skin);
    else byWeapon.set(key, [skin]);
  }

  const byName = (first: SkinSummary, second: SkinSummary) =>
    first.displayName.localeCompare(second.displayName);
  const sections: WeaponSection[] = [];

  for (const weapon of weapons) {
    const list = byWeapon.get(weapon.weaponUuid);
    if (!list) continue;
    sections.push({ key: weapon.weaponUuid, skins: list.sort(byName), title: weapon.displayName });
    byWeapon.delete(weapon.weaponUuid);
  }

  const rest = [...byWeapon.values()].flat();
  if (rest.length > 0) sections.push({ key: 'other', skins: rest.sort(byName), title: 'Other' });

  return sections;
}

/**
 * The same write the website's setSkinWatched action makes. RLS checks the
 * owner, and the (connection_id, user_id) foreign key refuses a Riot account
 * that belongs to someone else.
 */
export async function setSkinWatched(
  connectionId: string,
  skinUuid: string,
  watched: boolean,
): Promise<void> {
  if (!UUID.test(connectionId) || !UUID.test(skinUuid)) {
    throw new Error('This skin is not valid.');
  }

  const supabase = requireSupabase();
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new SignInRequiredError();

  const { error } = watched
    ? await supabase
        .from('watchlist')
        .upsert(
          { connection_id: connectionId, skin_uuid: skinUuid, user_id: userId },
          { ignoreDuplicates: true, onConflict: 'connection_id,skin_uuid' },
        )
    : await supabase
        .from('watchlist')
        .delete()
        .eq('user_id', userId)
        .eq('connection_id', connectionId)
        .eq('skin_uuid', skinUuid);

  if (error) throw new Error('Your watchlist could not be updated.');
}
