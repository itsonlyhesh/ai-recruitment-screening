import { Link } from 'react-router-dom';
import { MapPin, Briefcase, FileText, ArrowRight } from 'lucide-react';
import Badge, { getStatusBadgeVariant } from '../common/Badge';
import { getScoreTier } from '../../services/screeningService';

export default function CandidateCard({
  candidate,
  screeningId,
  rank,
  isSelectedForCompare,
  onToggleCompare,
  onStatusChange,
}) {
  const tier = getScoreTier(candidate.overallScore);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card transition-all hover:border-indigo-200 hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            #{rank}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/screenings/${screeningId}/candidates/${candidate.id}`}
                className="text-base font-semibold text-slate-900 hover:text-indigo-600"
              >
                {candidate.name}
              </Link>
              <Badge variant={getStatusBadgeVariant(candidate.status)}>
                {candidate.status}
              </Badge>
              <Badge variant={getStatusBadgeVariant(tier)}>{tier}</Badge>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {candidate.currentTitle} at{' '}
              <span className="font-medium text-slate-800">
                {candidate.currentCompany}
              </span>
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Briefcase className="h-3.5 w-3.5" />
                {candidate.yearsExperience} yrs exp
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {candidate.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" />
                {candidate.resumeFileName}
              </span>
            </div>
          </div>
        </div>

        {/* Score Circle */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
              AI Match
            </span>
            <span className="text-2xl font-bold tabular-nums text-indigo-600">
              {candidate.overallScore}%
            </span>
          </div>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
        {candidate.aiSummary}
      </p>

      {/* Matched skills */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {candidate.matchedSkills.slice(0, 6).map((skill) => (
          <span
            key={skill}
            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
          >
            {skill}
          </span>
        ))}
        {candidate.missingSkills.slice(0, 2).map((skill) => (
          <span
            key={skill}
            className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-600 line-through"
          >
            {skill}
          </span>
        ))}
      </div>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isSelectedForCompare}
              onChange={() => onToggleCompare(candidate.id)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Compare
          </label>

          <select
            aria-label={`Change status for ${candidate.name}`}
            value={candidate.status}
            onChange={(e) => onStatusChange(candidate.id, e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="Shortlisted">Shortlisted</option>
            <option value="Under Review">Under Review</option>
            <option value="On Hold">On Hold</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        <Link
          to={`/screenings/${screeningId}/candidates/${candidate.id}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
        >
          View full evaluation
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
