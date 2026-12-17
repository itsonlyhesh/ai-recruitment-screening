import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GitCompare, Trophy } from 'lucide-react';
import { useScreenings } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/common/Card';
import Badge, { getStatusBadgeVariant } from '../../components/common/Badge';
import ProgressBar from '../../components/common/ProgressBar';
import EmptyState from '../../components/common/EmptyState';

export default function CandidateComparisonPage() {
  const { isDemoMode } = useAuth();
  const { screenings, compareSelection, setCompareList, fetchCompareCandidates } =
    useScreenings();

  const activeScreeningId = compareSelection.screeningId || screenings[0]?.id;
  const activeScreening = screenings.find((s) => s.id === activeScreeningId) || screenings[0];
  const [displayedCandidates, setDisplayedCandidates] = useState([]);

  useEffect(() => {
    if (!activeScreeningId) return;
    fetchCompareCandidates(activeScreeningId, compareSelection.candidateIds)
      .then((list) => setDisplayedCandidates(list || []))
      .catch(() => setDisplayedCandidates([]));
  }, [activeScreeningId, compareSelection.candidateIds, fetchCompareCandidates]);

  if (!activeScreening) {
    return (
      <EmptyState
        icon={GitCompare}
        title="No screening sessions available"
        description="Create a screening session first to compare candidates side by side."
      />
    );
  }

  const bestOverall = Math.max(...displayedCandidates.map((c) => c.overallScore), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Candidate Comparison Matrix
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Side-by-side comparison across weighted AI scores, skills, experience, and credentials.
          </p>
        </div>

        <select
          aria-label="Select screening to compare"
          value={activeScreening.id}
          onChange={(e) => setCompareList(e.target.value, [])}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          {screenings.map((scr) => (
            <option key={scr.id} value={scr.id}>
              {scr.title}
            </option>
          ))}
        </select>
      </div>

      {displayedCandidates.length === 0 ? (
        <EmptyState
          icon={GitCompare}
          title="No scored candidates to compare"
          description="Select candidates from a screening's results page or wait for processing to complete."
        />
      ) : (
        <Card bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                  <th className="w-48 px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Dimension
                  </th>
                  {displayedCandidates.map((cand) => (
                    <th key={cand.id} className="px-5 py-4 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            to={
                              isDemoMode
                                ? `/screenings/${activeScreening.id}/candidates/${cand.id}`
                                : `/results/${cand.resultId}`
                            }
                            className="text-sm font-bold text-slate-900 hover:text-indigo-600 dark:text-white"
                          >
                            {cand.name}
                          </Link>
                          <p className="mt-0.5 text-xs font-normal text-slate-500">
                            {cand.currentTitle}
                          </p>
                        </div>
                        {cand.overallScore === bestOverall && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                            <Trophy className="h-3 w-3" />
                            Top
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                <tr>
                  <td className="px-6 py-4 font-semibold">Overall AI Match</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4">
                      <span className="text-xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                        {cand.overallScore}%
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-6 py-4 font-semibold">Status</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4">
                      <Badge variant={getStatusBadgeVariant(cand.status)}>{cand.status}</Badge>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-6 py-4 font-semibold">Required Skills</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4">
                      <ProgressBar value={cand.scores.skills} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-6 py-4 font-semibold">Experience Score</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4">
                      <ProgressBar value={cand.scores.experience} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-6 py-4 font-semibold">Education & Certs</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4 space-y-1">
                      <p>Education: {cand.scores.education}%</p>
                      <p>Certifications: {cand.scores.certifications ?? 0}%</p>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-6 py-4 font-semibold">Matched Skills</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4">
                      <div className="flex flex-wrap gap-1">
                        {cand.matchedSkills.map((sk) => (
                          <span key={sk} className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            {sk}
                          </span>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-6 py-4 font-semibold">Missing Skills</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4">
                      {cand.missingSkills.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {cand.missingSkills.map((sk) => (
                            <span key={sk} className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                              {sk}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="font-medium text-emerald-600">None</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-6 py-4 font-semibold">Explanation</td>
                  {displayedCandidates.map((cand) => (
                    <td key={cand.id} className="px-5 py-4 leading-relaxed text-slate-600 dark:text-slate-300">
                      {cand.aiSummary}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
