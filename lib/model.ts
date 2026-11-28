// Launch Radar's model: one sealed snapshot of the protocol universe in, one ranked board out.
//
// The board ranks every protocol that may still issue a token, strongest implied value first. A
// protocol is rankable when the snapshot records no token for it AND it is not a wrapped, staked or
// bridged product of a token that already trades, not a centralised exchange and not a versioned pool
// of another protocol: WBTC is Bitcoin on Ethereum and Binance staked ETH is ETH in a staking
// product, so neither is a protocol waiting on a launch of its own. Those protocols are set aside
// with their reason, shown apart from the ranking, never mixed into it. The snapshot's watchlist is
// the floor: every one of its 40 slugs is on the board, and the board adds every other rankable
// pre-token protocol, so the radar finds the early ones below the floor too.
//
// Implied value follows only from the snapshot's own figures, never from a hand-kept list of names:
//
//   base      = tvl_usd x BASE_MULTIPLE
//   dampener  = clamp((tvl_usd / SIZE_REFERENCE) ^ (SIZE_EXPONENT - 1), 0.5, 2.2)
//               a dollar of TVL is worth less in a giant protocol: the launch is shared among more
//               farmers, so value grows slower than TVL (exponent 0.85, not 1)
//   growth    = clamp(change_7d, -60, 150) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   age       = days from listed_at to the snapshot date (unknown: 365)
//   ageMult   = MATURITY_FLOOR + min(age, MATURITY_DAYS) / MATURITY_DAYS x MATURITY_RANGE
//               longer with no token means a larger user base waiting and a launch more overdue
//   implied   = max(1, round(base x dampener x growthMult x ageMult))
//
// Every row also carries risk flags derived from the same figures (a sharp seven-day TVL fall, a
// very young protocol, a thin TVL), and a farm plan whose action, capital and hold come from the
// protocol's own category, chains, TVL and age.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  base_multiple: number;
  size_exponent: number;
  size_reference: number;
  size_dampener_min: number;
  size_dampener_max: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  size_exponent: 0.85,
  size_reference: 1_000_000_000,
  size_dampener_min: 0.5,
  size_dampener_max: 2.2,
  growth_weight: 0.6,
  growth_floor: -60,
  growth_cap: 150,
  maturity_floor: 0.65,
  maturity_range: 0.45,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** How many rows each radar section carries at most. */
export const SECTION_ROWS = 12;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  risk_level: 'steady' | 'watch' | 'high';
  risk_flags: string[];
  model: {
    base_multiple: number;
    size_dampener: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one ranked row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  size_dampener: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  risk_level: 'steady' | 'watch' | 'high';
  risk_flags: string[];
  on_watchlist: boolean;
}

/** A protocol set aside from the ranking, with the reason it cannot launch a token of its own. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  reason: string;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One section of the radar: a named list of ranked rows. */
export interface RadarSection {
  id: string;
  title: string;
  note: string;
  slugs: string[];
}

/** A share bar: one label's share of the ranked board's TVL. */
export interface ShareBar {
  label: string;
  tvl_usd: number;
  share_pct: number;
}

/** Everything the dashboard needs: the board, the live set, the set-aside and the sections. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  set_aside_size: number;
  total_implied_usd: number;
  rows: RadarRow[];
  live: LiveRow[];
  set_aside: SetAsideRow[];
  sections: RadarSection[];
  chain_share: ShareBar[];
  category_share: ShareBar[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; dampener: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const rawDampener = Math.pow(protocol.tvl_usd / model.size_reference, model.size_exponent - 1);
  const dampener = Math.min(model.size_dampener_max, Math.max(model.size_dampener_min, rawDampener));
  const base = protocol.tvl_usd * model.base_multiple;
  const implied = Math.max(1, Math.round(base * dampener * growthMult * maturityMult));
  return { implied, dampener, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories whose product is another token's wrapped, staked or bridged form, or an exchange. */
const SET_ASIDE_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/** A name carrying a whole word wrapped, staked or staking is a product of a token that trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** A name beginning with an exchange's name is that exchange's product. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why a pre-token protocol cannot launch a token of its own, or null when it may. */
export function setAsideReason(p: SnapshotProtocol): string | null {
  if (p.category === 'CEX') return 'a centralised exchange: its token, if any, is the exchange\u2019s own';
  if (p.category === 'Bridge' || p.category === 'Canonical Bridge') return 'a bridge: it moves a token that already trades';
  if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') {
    return 'a staked product of a token that already trades';
  }
  if (VERSIONED.test(p.name)) return 'a versioned pool of another protocol';
  if (WRAPPED_WORD.test(p.name)) return 'a wrapped or staked product of a token that already trades';
  if (EXCHANGE_PREFIX.test(p.name)) return 'an exchange\u2019s own product';
  return null;
}

/** Whether a protocol is one the board may rank: pre-token and able to launch a token of its own. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && setAsideReason(p) === null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Risk flags from the protocol's own figures: a sharp fall, a very young age, a thin TVL. */
export function riskFlags(p: SnapshotProtocol, age: number | null): string[] {
  const flags: string[] = [];
  const growth = finite(p.change_7d, 0);
  if (p.change_7d !== null && growth <= -20) flags.push(`TVL fell ${Math.abs(growth).toFixed(1)}% in seven days`);
  else if (p.change_7d !== null && growth <= -10) flags.push(`TVL fell ${Math.abs(growth).toFixed(1)}% in seven days`);
  if (age !== null && age < 90) flags.push(`listed only ${age} days ago`);
  if (p.tvl_usd < 10_000_000) flags.push('TVL under $10M');
  return flags;
}

/** The risk level from the flags: a sharp fall, or young and thin together, is high. */
export function riskLevel(p: SnapshotProtocol, age: number | null): 'steady' | 'watch' | 'high' {
  const growth = finite(p.change_7d, 0);
  if (p.change_7d !== null && growth <= -20) return 'high';
  if (age !== null && age < 90 && p.tvl_usd < 10_000_000) return 'high';
  if (riskFlags(p, age).length > 0) return 'watch';
  return 'steady';
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, below the floor or above it. The
  // watchlist rule is a floor, never a ceiling, and a protocol the list leaves out is no worse a
  // subject: the board ranks them all, so the radar finds the early ones the floor misses.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const { implied, dampener, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, model);
    return { p, implied, dampener, growthPct, growthMult, maturityMult, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    risk_level: riskLevel(s.p, s.age),
    risk_flags: riskFlags(s.p, s.age),
    model: {
      base_multiple: model.base_multiple,
      size_dampener: round4(s.dampener),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The qualifying action a farmer repeats each week, from the protocol's category. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'a supply, a borrow or a repayment';
  if (c.includes('dex') || c.includes('yield') || c.includes('farm') || c.includes('leveraged')) return 'a swap or a liquidity change';
  if (c.includes('bridge')) return 'a bridge or a swap on the destination chain';
  if (c.includes('staking') || c.includes('restak')) return 'a stake, an unstake or a claim of rewards';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return 'a trade or a close of a position';
  if (c.includes('prediction')) return 'a market position or a settlement';
  if (c.includes('rwa')) return 'a mint, a hold check or a redemption';
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) return 'a deposit or a rebalance check';
  return 'a deposit, a swap or a vote';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('uncollateralized')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity manager')) {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  }
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged trade.`;
  }
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('onchain capital')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  }
  if (c.includes('stable') || c.includes('algo-stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('launchpad')) return `Join ${name}'s next sale on ${chain} with $${capital} and hold the allocation.`;
  if (c.includes('payment')) return `Pay $${capital} through ${name} on ${chain} and keep the receipt.`;
  if (c.includes('privacy')) return `Move $${capital} through ${name}'s private pool on ${chain} and keep the note.`;
  if (c.includes('ai agent') || c.includes('decentralized ai')) return `Run $${capital} through ${name}'s agent task on ${chain} and keep the output.`;
  if (c.includes('nft marketplace')) return `List or buy one item on ${name} with $${capital} and keep the receipt.`;
  if (c.includes('token locker')) return `Lock $${capital} of tokens in ${name} on ${chain} and keep the lock receipt.`;
  if (c.includes('index')) return `Buy $${capital} of the ${name} index on ${chain} and hold the shares.`;
  if (c.includes('governance')) return `Deposit $${capital} into ${name} on ${chain} and vote on one proposal.`;
  if (c.includes('basis trad')) return `Open $${capital} of the basis position ${name} runs on ${chain} and hold it.`;
  if (c.includes('synthetic')) return `Mint $${capital} of the synthetic asset on ${name} and hold it.`;
  if (c.includes('chain')) return `Use $${capital} of ${name}'s own app on ${chain} and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age, seven-day growth), never from a
 * hand-written list of names. A protocol whose TVL fell sharply gets a small-position warning
 * instead of a plain hold step.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const weekly = weeklyActionFor(p);
  const growth = finite(p.change_7d, 0);
  const riskStep: FarmStep =
    p.change_7d !== null && growth <= -20
      ? {
          text: `Its TVL fell ${Math.abs(growth).toFixed(1)}% in seven days, so keep this first position small at $${capital} and check the protocol's own announcements before adding more.`,
          cost: `the $${capital} stays in the position`,
          time: '10 minutes to check',
        }
      : {
          text: `Check the protocol's own points or rewards page once a week and confirm your activity is counted.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        };
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as ${weekly}, so the position stays active.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    riskStep,
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Set a calendar reminder for the claim window and write the wallet, the dates and every transaction in a farm log; unwind the position if its TVL falls another 20% in a week.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The set-aside protocols, biggest TVL first, each with its reason. */
export function setAsideRows(snapshot: Snapshot): SetAsideRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && setAsideReason(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      reason: setAsideReason(p)!,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    size_dampener: row.model.size_dampener,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    risk_level: row.risk_level,
    risk_flags: row.risk_flags,
    on_watchlist: watchlist.has(row.slug),
  };
}

/** A section's slugs from a row predicate, strongest implied value first. */
function sectionRows(board: BoardRow[], keep: (r: BoardRow) => boolean): string[] {
  return board.filter(keep).slice(0, SECTION_ROWS).map((r) => r.slug);
}

/** The radar's sections, each a named list of the board's own rows. */
export function buildSections(board: BoardRow[], snapshot: Snapshot): RadarSection[] {
  const asOfMs = Date.parse(`${snapshot.as_of}T00:00:00Z`);
  const newCutoff = asOfMs - 180 * DAY_MS;
  // The dollar flow over seven days: TVL now minus TVL then, where TVL then is TVL now divided
  // by (1 + growth). TVL x growth alone overstates a huge rise, because the growth is a share of
  // the smaller TVL a week ago, not of today's.
  const flow = (r: BoardRow): number => {
    const g = (r.change_7d === null ? 0 : r.change_7d) / 100;
    return (r.tvl_usd * g) / (1 + g);
  };
  const byFlow = [...board].sort((a, b) => Math.abs(flow(b)) - Math.abs(flow(a))).slice(0, SECTION_ROWS).map((r) => r.slug);
  return [
    {
      id: 'watchlist',
      title: 'Watchlist',
      note: 'The 40 protocols at or above the $50M floor with no token on record, ranked by implied value.',
      slugs: sectionRows(board, (r) => snapshot.watchlist.includes(r.slug)),
    },
    {
      id: 'new',
      title: 'New launches',
      note: 'Pre-token protocols first listed in the 180 days before the snapshot, ranked by implied value.',
      slugs: sectionRows(
        board,
        (r) => r.listed_at !== null && Date.parse(`${r.listed_at}T00:00:00Z`) >= newCutoff,
      ),
    },
    {
      id: 'hot',
      title: 'Hot and trending',
      note: 'Pre-token protocols whose TVL grew at least 15% in seven days, ranked by implied value.',
      slugs: sectionRows(board, (r) => r.change_7d !== null && r.change_7d >= 15),
    },
    {
      id: 'nearing',
      title: 'Nearing launch',
      note: 'Old and large with no token yet: listed at least 540 days ago with $50M or more of TVL.',
      slugs: sectionRows(board, (r) => r.age_days !== null && r.age_days >= 540 && r.tvl_usd >= 50_000_000),
    },
    {
      id: 'flows',
      title: 'Largest capital flows',
      note: 'The biggest seven-day dollar moves in TVL, in or out, across the ranked board.',
      slugs: byFlow,
    },
    {
      id: 'risk',
      title: 'Risk watch',
      note: 'High-risk rows: a TVL fall of 20% or more in seven days, or very young and thin together.',
      slugs: sectionRows(board, (r) => r.risk_level === 'high'),
    },
  ];
}

/** TVL shares by label across the ranked board, biggest first, top 8 plus the rest. */
export function shareBars(board: BoardRow[], labelOf: (r: BoardRow) => string): ShareBar[] {
  const totals = new Map<string, number>();
  let total = 0;
  for (const r of board) {
    const label = labelOf(r);
    totals.set(label, (totals.get(label) ?? 0) + r.tvl_usd);
    total += r.tvl_usd;
  }
  const bars = [...totals.entries()]
    .map(([label, tvl_usd]) => ({ label, tvl_usd, share_pct: Math.round((tvl_usd / total) * 1000) / 10 }))
    .sort((a, b) => b.tvl_usd - a.tvl_usd);
  const top = bars.slice(0, 8);
  const rest = bars.slice(8).reduce((sum, b) => sum + b.tvl_usd, 0);
  if (rest > 0) {
    top.push({ label: `Other (${bars.length - 8})`, tvl_usd: rest, share_pct: Math.round((rest / total) * 1000) / 10 });
  }
  return top;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const setAside = setAsideRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const totalImplied = board.reduce((sum, r) => sum + r.implied_value_usd, 0);
  const chainShare = shareBars(board, (r) => (r.chains.length > 0 ? r.chains[0]! : 'Unnamed chain'));
  const categoryShare = shareBars(board, (r) => r.category ?? 'Other');
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    set_aside_size: setAside.length,
    total_implied_usd: totalImplied,
    rows: board.map((r) => radarRow(r, watchlist)),
    live,
    set_aside: setAside,
    sections: buildSections(board, snapshot),
    chain_share: chainShare,
    category_share: categoryShare,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
