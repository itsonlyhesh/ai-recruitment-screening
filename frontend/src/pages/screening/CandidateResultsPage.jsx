import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Search,
  GitCompare,
  BarChart3,
  Users,
  Download,
  FileSpreadsheet,
  FileText,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import { useScreenings } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/common/Card';
import Badge, { getStatusBadgeVariant } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import ProgressBar from '../../components/common/ProgressBar';

export default function CandidateResultsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isDemoMode } = useAuth();
  const {
    compareSelection,
    toggleCompareCandidate,
    updateCandidateStatus,
    setCompareList,
    fetchSessionResults,
    fetchSessionStatus,
    downloadSessionReport,
    extractApiError,
  } = useScreenings();

  const [session, setSession] = useState(null);
  const [statusData, setStatusData] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [minScore, setMinScore] = useState(0);
  const [minExp, setMinExp] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [sortBy, setSortBy] = useState('-overall_score');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSessionResults(id, {
        page,
        q: search || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        min_score: minScore > 0 ? minScore : undefined,
        min_experience: minExp !== '' ? minExp : undefined,
        skill: skillFilter || undefined,
        sort: sortBy,
      });

      let rows = data.results || [];
      if (isDemoMode) {
        const q = search.trim().toLowerCase();
        rows = rows.filter((c) => {
          const stOk = statusFilter === 'all' || c.status.toLowerCase().replace(' ', '_') === statusFilter;
          const scOk = c.overallScore >= minScore;
          const expOk = minExp === '' || (c.yearsExperience ?? 0) >= Number(minExp);
          const skOk = !skillFilter || c.matchedSkills.some((s) => s.toLowerCase().includes(skillFilter.toLowerCase()));
          const qOk = !q || c.name.toLowerCase().includes(q) || c.currentTitle.toLowerCase().includes(q);
          return stOk && scOk && expOk && skOk && qOk;
        });
      }

      setSession(data.session);
      setCandidates(rows);
      setTotalCount(isDemoMode ? rows.length : data.count);
      setHasNext(Boolean(data.next));
      setHasPrev(Boolean(data.previous));

      if (!isDemoMode) {
        const st = await fetchSessionStatus(id);
        setStatusData(st);
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to load screening results'));
    } finally {
      setLoading(false);
    }
  }, [
    id,
    page,
    search,
    statusFilter,
    minScore,
    minExp,
    skillFilter,
    sortBy,
    isDemoMode,
    fetchSessionResults,
    fetchSessionStatus,
    extractApiError,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll live status while Celery worker is processing
  useEffect(() => {
    if (isDemoMode || !statusData) return;
    if (statusData.status !== 'queued' && statusData.status !== 'processing') return;
    const timer = setInterval(async () => {
      try {
        const st = await fetchSessionStatus(id);
        setStatusData(st);
        if (st.status !== 'queued' && st.status !== 'processing') {
          loadData();
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [id, isDemoMode, statusData, fetchSessionStatus, loadData]);

  const handleStatusChange = async (cand, newLabel) => {
    try {
      await updateCandidateStatus(id, cand.resultId || cand.id, newLabel);
      setCandidates((prev) =>
        prev.map((c) => (c.id === cand.id ? { ...c, status: newLabel } : c))
      );
      toast.success(`Updated ${cand.name} → ${newLabel}`);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update status'));
    }
  };

  const handleExport = async (fmt) => {
    if (isDemoMode) {
      navigate(`/reports?screening=${id}`);
      return;
    }
    try {
      await downloadSessionReport(id, fmt);
      toast.success(`Downloaded ${fmt.toUpperCase()} report`);
    } catch (err) {
      toast.error(extractApiError(err, `Failed to export ${fmt}`));
    }
  };

  if (!loading && !session) {
    return (
      <EmptyState
        icon={Users}
        title="Screening session not found"
        description="This screening session could not be located."
        actionLabel="Back to Screenings"
        onAction={() => navigate('/screenings')}
      />
    );
  }

  const selectedIds =
    compareSelection.screeningId === id ? compareSelection.candidateIds : [];

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/screenings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to all screenings
        </Link>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {session?.title || 'Screening Results'}
              </h1>
              {session?.status && (
                <Badge variant={getStatusBadgeVariant(session.status)}>
                  {session.status}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {session?.department} · {session?.location} · {totalCount} ranked candidates
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadData}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setCompareList(id, candidates.slice(0, 3).map((c) => c.id));
                navigate('/compare');
              }}
            >
              <GitCompare className="h-4 w-4" />
              Compare Top 3
            </Button>
            {!isDemoMode && (
              <>
                <Button variant="secondary" size="sm" onClick={() => handleExport('csv')}>
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleExport('xlsx')}>
                  <FileSpreadsheet className="h-4 w-4" />
                  Excel
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleExport('pdf')}>
                  <FileText className="h-4 w-4" />
                  PDF
                </Button>
              </>
            )}
            <Button variant="primary" size="sm" onClick={() => navigate(`/reports?screening=${id}`)}>
              <BarChart3 className="h-4 w-4" />
              Full Report
            </Button>
          </div>
        </div>
      </div>

      {/* Processing Progress Tracker */}
      {statusData && (
        <Card title="Async Document & AI Processing Progress">
          <div className="space-y-3">
            <ProgressBar
              label={`Overall Completion (${statusData.processed_count}/${statusData.total_uploaded} processed)`}
              value={statusData.completion_percentage}
            />
            <div className="grid grid-cols-2 gap-3 text-center text-xs sm:grid-cols-6">
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800">
                <span className="text-slate-500">Uploaded</span>
                <p className="text-base font-bold">{statusData.total_uploaded}</p>
              </div>
              <div className="rounded-lg bg-emerald-50 p-2.5 dark:bg-emerald-950/40">
                <span className="text-emerald-700 dark:text-emerald-300">Processed</span>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-300">{statusData.processed_count}</p>
              </div>
              <div className="rounded-lg bg-indigo-50 p-2.5 dark:bg-indigo-950/40">
                <span className="text-indigo-700 dark:text-indigo-300">Processing</span>
                <p className="text-base font-bold text-indigo-700 dark:text-indigo-300">{statusData.processing_count}</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-2.5 dark:bg-amber-950/40">
                <span className="text-amber-700 dark:text-amber-300">Remaining</span>
                <p className="text-base font-bold text-amber-700 dark:text-amber-300">{statusData.remaining_count}</p>
              </div>
              <div className="rounded-lg bg-slate-100 p-2.5 dark:bg-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Duplicates</span>
                <p className="text-base font-bold">{statusData.duplicate_count}</p>
              </div>
              <div className="rounded-lg bg-rose-50 p-2.5 dark:bg-rose-950/40">
                <span className="text-rose-700 dark:text-rose-300">Failed</span>
                <p className="text-base font-bold text-rose-700 dark:text-rose-300">{statusData.failed_count}</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Filter & Sort Controls */}
      <Card bodyClassName="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
          <div className="relative md:col-span-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search name, email, role..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="text"
              value={skillFilter}
              onChange={(e) => {
                setPage(1);
                setSkillFilter(e.target.value);
              }}
              placeholder="Filter skill (e.g. Python)"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="number"
              min="0"
              value={minExp}
              onChange={(e) => {
                setPage(1);
                setMinExp(e.target.value);
              }}
              placeholder="Min yrs exp"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="all">All Statuses</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="under_review">Under Review</option>
              <option value="on_hold">On Hold</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="shrink-0 text-xs font-medium text-slate-600 dark:text-slate-300">
              Min {minScore}%
            </span>
            <input
              type="range"
              min="0"
              max="90"
              step="5"
              value={minScore}
              onChange={(e) => {
                setPage(1);
                setMinScore(Number(e.target.value));
              }}
              className="w-full accent-indigo-600"
            />
          </div>
        </div>
      </Card>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 dark:border-indigo-900 dark:bg-indigo-950/40">
          <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
            {selectedIds.length} candidate(s) selected for side-by-side comparison
          </p>
          <Button
            variant="primary"
            size="sm"
            disabled={selectedIds.length < 2}
            onClick={() => navigate('/compare')}
          >
            <GitCompare className="h-4 w-4" />
            Compare Selected ({selectedIds.length})
          </Button>
        </div>
      )}

      {/* Ranked Results Table */}
      <Card bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Compare</th>
                <th className="px-3 py-3">Rank</th>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-3 py-3">Exp</th>
                <th className="px-3 py-3">Match</th>
                <th className="px-3 py-3">Tech</th>
                <th className="px-3 py-3">Exp Score</th>
                <th className="px-3 py-3">Edu</th>
                <th className="px-3 py-3">Cert</th>
                <th className="px-4 py-3">Missing Required Skills</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={12} className="px-6 py-10 text-center text-sm text-slate-500">
                    Loading candidate rankings...
                  </td>
                </tr>
              ) : candidates.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-6 py-10 text-center text-sm text-slate-500">
                    No candidates match your current filter criteria.
                  </td>
                </tr>
              ) : (
                candidates.map((cand, idx) => (
                  <tr key={cand.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(cand.id)}
                        onChange={() => toggleCompareCandidate(id, cand.id)}
                        aria-label={`Select ${cand.name} to compare`}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-700 dark:text-slate-300">
                      #{cand.rank || idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={
                          isDemoMode
                            ? `/screenings/${id}/candidates/${cand.id}`
                            : `/results/${cand.resultId}`
                        }
                        className="text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                      >
                        {cand.name}
                      </Link>
                      <p className="text-[11px] text-slate-500">{cand.email}</p>
                      <p className="text-[11px] text-slate-500">{cand.currentTitle}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-medium">
                      {cand.yearsExperience !== null && cand.yearsExperience !== undefined
                        ? `${cand.yearsExperience} yrs`
                        : 'Unknown'}
                    </td>
                    <td className="px-3 py-3 font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                      {cand.overallScore}%
                    </td>
                    <td className="px-3 py-3 tabular-nums">{cand.scores.skills}%</td>
                    <td className="px-3 py-3 tabular-nums">{cand.scores.experience}%</td>
                    <td className="px-3 py-3 tabular-nums">{cand.scores.education}%</td>
                    <td className="px-3 py-3 tabular-nums">{cand.scores.certifications ?? 0}%</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {cand.missingSkills.length === 0 ? (
                          <span className="text-emerald-600 font-medium">None</span>
                        ) : (
                          cand.missingSkills.slice(0, 4).map((sk) => (
                            <span
                              key={sk}
                              className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                            >
                              {sk}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Status for ${cand.name}`}
                        value={cand.status}
                        onChange={(e) => handleStatusChange(cand, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="Shortlisted">Shortlisted</option>
                        <option value="Under Review">Under Review</option>
                        <option value="On Hold">On Hold</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={
                          isDemoMode
                            ? `/screenings/${id}/candidates/${cand.id}`
                            : `/results/${cand.resultId}`
                        }
                        className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {(hasPrev || hasNext) && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs dark:border-slate-800">
            <Button
              variant="secondary"
              size="sm"
              disabled={!hasPrev}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-slate-500">Page {page}</span>
            <Button
              variant="secondary"
              size="sm"
              disabled={!hasNext}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
