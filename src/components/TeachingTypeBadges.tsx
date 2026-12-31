const TYPES = [
  { label: "Lecture", short: "L" },
  { label: "Tutorial", short: "T" },
  { label: "Practical", short: "P" }
] as const;

export default function TeachingTypeBadges({ classType }: { classType: string }) {
  const enabled = TYPES.filter((type) => classType.includes(type.label));
  if (!enabled.length) return null;
  return <div className="teaching-type-badges" aria-label={`Teaching types: ${enabled.map((type) => type.label).join(", ")}`}>
    {enabled.map((type) => <span className="teaching-type-badge" key={type.label} title={type.label}>{type.short}</span>)}
  </div>;
}
