import { TIER_COLOR, type Tier } from '../lib/hcore';

export default function TierBadge({
  tier,
  title,
}: {
  tier: Tier;
  title?: string;
}) {
  return (
    <span
      title={title ?? `HCORE tier ${tier} (placeholder rule)`}
      className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-bold tracking-wide"
      style={{
        color: TIER_COLOR[tier],
        border: `1px solid ${TIER_COLOR[tier]}66`,
        background: `${TIER_COLOR[tier]}14`,
      }}
    >
      HCORE {tier}
    </span>
  );
}
