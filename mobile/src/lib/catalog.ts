import { requireSupabase } from './supabase';

/**
 * Catalog reads, mirroring the website's loaders in src/lib/catalog. The
 * catalog tables are readable by any signed-in VAL Checker user.
 */

const PAGE_SIZE = 1_000;

export interface Tier {
  /** "#RRGGBBAA", or null when the tier carries no colour. */
  readonly color: string | null;
  readonly icon: string | null;
  readonly name: string;
  readonly rank: number;
  readonly uuid: string;
}

export interface Weapon {
  readonly categoryLabel: string;
  readonly categoryOrdinal: number;
  readonly displayIcon: string | null;
  readonly displayName: string;
  readonly weaponUuid: string;
}

export interface SkinSummary {
  readonly displayIcon: string | null;
  readonly displayName: string;
  readonly fullRender: string | null;
  readonly skinUuid: string;
  readonly tier: Tier | null;
}

export interface Chroma {
  readonly chromaUuid: string;
  readonly displayIcon: string | null;
  readonly fullRender: string | null;
  readonly name: string;
  readonly swatch: string | null;
}

export interface Level {
  readonly levelUuid: string;
  readonly name: string;
  readonly ordinal: number;
}

export interface SkinDetail extends SkinSummary {
  readonly chromas: readonly Chroma[];
  readonly levels: readonly Level[];
  readonly wallpaper: string | null;
  readonly weaponName: string;
  readonly weaponUuid: string;
}

// The in-game collection screen's section order, keyed by the suffix of the
// upstream EEquippableCategory enum (same table as weapon-categories.ts).
const CATEGORY_BY_SUFFIX: Readonly<Record<string, { label: string; ordinal: number }>> = {
  Heavy: { label: 'Machine guns', ordinal: 5 },
  Melee: { label: 'Melee', ordinal: 6 },
  Rifle: { label: 'Rifles', ordinal: 2 },
  SMG: { label: 'SMGs', ordinal: 1 },
  Shotgun: { label: 'Shotguns', ordinal: 4 },
  Sidearm: { label: 'Sidearms', ordinal: 0 },
  Sniper: { label: 'Sniper rifles', ordinal: 3 },
};

function categoryFor(category: string | null): { label: string; ordinal: number } {
  const suffix = category?.split('::').at(-1) ?? '';
  // Unlike the website's sync, the app never throws on a new weapon class.
  return CATEGORY_BY_SUFFIX[suffix] ?? { label: 'Other', ordinal: 99 };
}

function sentenceCase(label: string): string {
  return label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
}

function tierColor(highlight: string | null): string | null {
  return highlight && /^[0-9a-f]{8}$/i.test(highlight) ? `#${highlight}` : null;
}

interface TierRow {
  content_tier_uuid: string;
  display_icon: string | null;
  display_name: string;
  highlight_color: string | null;
  rank: number;
}

let tiersPromise: Promise<ReadonlyMap<string, Tier>> | null = null;

export function loadTiers(): Promise<ReadonlyMap<string, Tier>> {
  tiersPromise ??= (async () => {
    const { data, error } = await requireSupabase()
      .from('content_tiers')
      .select('content_tier_uuid, display_name, display_icon, highlight_color, rank');

    if (error) {
      tiersPromise = null;
      throw new Error('Skin tiers could not be loaded.');
    }

    return new Map(
      ((data ?? []) as TierRow[]).map((row) => [
        row.content_tier_uuid,
        {
          color: tierColor(row.highlight_color),
          icon: row.display_icon,
          name: row.display_name,
          rank: row.rank,
          uuid: row.content_tier_uuid,
        },
      ]),
    );
  })();

  return tiersPromise;
}

interface WeaponRow {
  category: string | null;
  display_icon: string | null;
  display_name: string;
  inventory_label: string | null;
  inventory_ordinal: number | null;
  weapon_uuid: string;
}

export async function loadWeapons(): Promise<readonly Weapon[]> {
  const { data, error } = await requireSupabase()
    .from('weapons')
    .select(
      'weapon_uuid, display_name, display_icon, inventory_label, inventory_ordinal, category',
    );

  if (error) {
    throw new Error('Weapons could not be loaded.');
  }

  return ((data ?? []) as WeaponRow[])
    .map((row): Weapon => {
      const category =
        row.inventory_label !== null && row.inventory_ordinal !== null
          ? { label: sentenceCase(row.inventory_label), ordinal: row.inventory_ordinal }
          : categoryFor(row.category);

      return {
        categoryLabel: category.label,
        categoryOrdinal: category.ordinal,
        displayIcon: row.display_icon,
        displayName: row.display_name,
        weaponUuid: row.weapon_uuid,
      };
    })
    .sort(
      (first, second) =>
        first.categoryOrdinal - second.categoryOrdinal ||
        first.displayName.localeCompare(second.displayName),
    );
}

interface SkinRow {
  content_tier_uuid: string | null;
  display_icon: string | null;
  display_name: string;
  full_render: string | null;
  skin_uuid: string;
}

function toSkinSummary(row: SkinRow, tiers: ReadonlyMap<string, Tier>): SkinSummary {
  return {
    displayIcon: row.display_icon,
    displayName: row.display_name,
    fullRender: row.full_render,
    skinUuid: row.skin_uuid,
    tier: row.content_tier_uuid ? (tiers.get(row.content_tier_uuid) ?? null) : null,
  };
}

export async function loadWeaponSkins(weaponUuid: string): Promise<{
  readonly skins: readonly SkinSummary[];
  readonly weaponName: string;
}> {
  const supabase = requireSupabase();
  const [weapon, tiers] = await Promise.all([
    supabase.from('weapons').select('display_name').eq('weapon_uuid', weaponUuid).maybeSingle(),
    loadTiers(),
  ]);

  if (weapon.error || !weapon.data) {
    throw new Error('This weapon could not be found.');
  }

  const skins: SkinSummary[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('skins')
      .select('skin_uuid, display_name, display_icon, full_render, content_tier_uuid')
      .eq('weapon_uuid', weaponUuid)
      .order('display_name', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      throw new Error('Skins could not be loaded.');
    }

    const page = (data ?? []) as SkinRow[];
    skins.push(...page.map((row) => toSkinSummary(row, tiers)));

    if (page.length < PAGE_SIZE) break;
  }

  return { skins, weaponName: (weapon.data as { display_name: string }).display_name };
}

export async function searchSkins(query: string): Promise<readonly SkinSummary[]> {
  const term = query.trim().replace(/[%_,()]/g, ' ').trim();
  if (term.length < 2) return [];

  const [{ data, error }, tiers] = await Promise.all([
    requireSupabase()
      .from('skins')
      .select('skin_uuid, display_name, display_icon, full_render, content_tier_uuid')
      .ilike('display_name', `%${term}%`)
      .order('display_name', { ascending: true })
      .limit(60),
    loadTiers(),
  ]);

  if (error) {
    throw new Error('Search is unavailable right now.');
  }

  return ((data ?? []) as SkinRow[]).map((row) => toSkinSummary(row, tiers));
}

interface SkinDetailRow extends SkinRow {
  wallpaper: string | null;
  weapon_uuid: string | null;
}

interface ChromaRow {
  chroma_uuid: string;
  display_icon: string | null;
  display_name: string;
  full_render: string | null;
  ordinal: number;
  swatch: string | null;
  variant_label: string | null;
}

interface LevelRow {
  display_name: string | null;
  level_uuid: string;
  ordinal: number | null;
}

export async function loadSkinDetail(skinUuid: string): Promise<SkinDetail> {
  const supabase = requireSupabase();
  const [skin, chromas, levels, tiers] = await Promise.all([
    supabase
      .from('skins')
      .select(
        'skin_uuid, display_name, display_icon, full_render, content_tier_uuid, wallpaper, weapon_uuid',
      )
      .eq('skin_uuid', skinUuid)
      .maybeSingle(),
    supabase
      .from('skin_chromas')
      .select('chroma_uuid, display_name, variant_label, display_icon, full_render, swatch, ordinal')
      .eq('skin_uuid', skinUuid)
      .order('ordinal', { ascending: true }),
    supabase
      .from('skin_levels')
      .select('level_uuid, display_name, ordinal')
      .eq('skin_uuid', skinUuid)
      .order('ordinal', { ascending: true }),
    loadTiers(),
  ]);

  if (skin.error || !skin.data || chromas.error || levels.error) {
    throw new Error('This skin could not be loaded.');
  }

  const row = skin.data as SkinDetailRow;
  let weaponName = '';
  if (row.weapon_uuid) {
    const weapon = await supabase
      .from('weapons')
      .select('display_name')
      .eq('weapon_uuid', row.weapon_uuid)
      .maybeSingle();
    weaponName = (weapon.data as { display_name: string } | null)?.display_name ?? '';
  }

  return {
    ...toSkinSummary(row, tiers),
    chromas: ((chromas.data ?? []) as ChromaRow[]).map((chroma) => ({
      chromaUuid: chroma.chroma_uuid,
      displayIcon: chroma.display_icon,
      fullRender: chroma.full_render,
      name: chroma.variant_label ?? chroma.display_name,
      swatch: chroma.swatch,
    })),
    levels: ((levels.data ?? []) as LevelRow[]).map((level, index) => ({
      levelUuid: level.level_uuid,
      name: level.display_name ?? `Level ${index + 1}`,
      ordinal: level.ordinal ?? index,
    })),
    wallpaper: row.wallpaper,
    weaponName,
    weaponUuid: row.weapon_uuid ?? '',
  };
}

/** Resolve all visible offers together, using the same tiers as Collection. */
export async function loadOfferTiers(ids: readonly string[]): Promise<Map<string, Tier>> {
  const result = new Map<string, Tier>();
  if (!ids.length) return result;

  const [tiers, skins] = await Promise.all([
    loadTiers(),
    requireSupabase().from('skins').select('skin_uuid, content_tier_uuid').in('skin_uuid', ids),
  ]);
  for (const row of skins.data ?? []) {
    const tier = tiers.get(row.content_tier_uuid);
    if (tier) result.set(row.skin_uuid, tier);
  }
  return result;
}
