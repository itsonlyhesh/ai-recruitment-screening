export function getScoreBarColor(score) {
  if (score >= 85) return 'bg-emerald-500';
  if (score >= 70) return 'bg-indigo-600';
  if (score >= 55) return 'bg-amber-500';
  return 'bg-rose-500';
}

export default function ProgressBar({
  value = 0,
  label,
  showPercent = true,
  heightClass = 'h-2',
  barClass,
}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const fillColor = barClass || getScoreBarColor(clamped);

  return (
    <div className="w-full">
      {(label || showPercent) && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          {label && <span className="font-medium text-slate-700">{label}</span>}
          {showPercent && (
            <span className="font-semibold tabular-nums text-slate-900">
              {clamped}%
            </span>
          )}
        </div>
      )}
      <div className={`w-full overflow-hidden rounded-full bg-slate-100 ${heightClass}`}>
        <div
          className={`h-full rounded-full transition-all duration-500 ${fillColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
