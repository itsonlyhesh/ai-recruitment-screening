import { CheckCircle2, XCircle, Sparkles } from 'lucide-react';

export default function SkillMatchMatrix({
  matchedSkills = [],
  missingSkills = [],
  bonusSkills = [],
}) {
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          <span>Matched Required Skills ({matchedSkills.length})</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {matchedSkills.length > 0 ? (
            matchedSkills.map((skill) => (
              <span
                key={skill}
                className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
              >
                {skill}
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-400">None detected</span>
          )}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-rose-700">
          <XCircle className="h-4 w-4" />
          <span>Missing / Unverified Skills ({missingSkills.length})</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {missingSkills.length > 0 ? (
            missingSkills.map((skill) => (
              <span
                key={skill}
                className="rounded-md bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 ring-1 ring-rose-200"
              >
                {skill}
              </span>
            ))
          ) : (
            <span className="text-xs text-emerald-600 font-medium">
              All required JD skills verified
            </span>
          )}
        </div>
      </div>

      {bonusSkills.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
            <Sparkles className="h-4 w-4" />
            <span>Additional Relevant Skills ({bonusSkills.length})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {bonusSkills.map((skill) => (
              <span
                key={skill}
                className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
