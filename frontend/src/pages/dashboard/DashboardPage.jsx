import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Users,
  Sparkles,
  CheckCircle2,
  FilePlus2,
  ArrowRight,
  BarChart3,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { useScreenings } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';
import StatCard from '../../components/common/StatCard';
import Card from '../../components/common/Card';
import Badge, { getStatusBadgeVariant } from '../../components/common/Badge';
import Button from '../../components/common/Button';

export default function DashboardPage() {
  const { user, isDemoMode } = useAuth();
  const { screenings, dashboardStats } = useScreenings();
  const navigate = useNavigate();

  const demoCandidates = screenings.flatMap((s) =>
    (s.candidates || []).map((c) => ({
      ...c,
      screeningId: s.id,
      screeningTitle: s.title,
    }))
  );

  const totalSessions = isDemoMode
    ? screenings.length
    : (dashboardStats?.total_sessions ?? screenings.length);
  const totalResumesProcessed = isDemoMode
    ? demoCandidates.length
    : (dashboardStats?.total_resumes_processed ?? 0);
  const totalCandidates = isDemoMode
    ? demoCandidates.length
    : (dashboardStats?.total_candidates ?? 0);
  const avgScore = isDemoMode
    ? demoCandidates.length
      ? Math.round(demoCandidates.reduce((sum, c) => sum + c.overallScore, 0) / demoCandidates.length)
      : 0
    : (dashboardStats?.average_matching_score ?? 0);
  const shortlistedCount = isDemoMode
    ? demoCandidates.filter((c) => c.status === 'Shortlisted').length
    : (dashboardStats?.shortlisted_candidates ?? 0);

  const dist = dashboardStats?.score_distribution;
  const chartData = isDemoMode
    ? [
        {
          tier: '85-100%',
          count: demoCandidates.filter((c) => c.overallScore >= 85).length,
          color: '#10b981',
        },
        {
          tier: '70-84%',
          count: demoCandidates.filter((c) => c.overallScore >= 70 && c.overallScore < 85).length,
          color: '#4f46e5',
        },
        {
          tier: '55-69%',
          count: demoCandidates.filter((c) => c.overallScore >= 55 && c.overallScore < 70).length,
          color: '#f59e0b',
        },
        {
          tier: '<55%',
          count: demoCandidates.filter((c) => c.overallScore < 55).length,
          color: '#f43f5e',
        },
      ]
    : [
        { tier: '85-100%', count: dist?.strong_85_100 ?? 0, color: '#10b981' },
        { tier: '70-84%', count: dist?.good_70_84 ?? 0, color: '#4f46e5' },
        { tier: '55-69%', count: dist?.partial_55_69 ?? 0, color: '#f59e0b' },
        { tier: '<55%', count: dist?.low_under_55 ?? 0, color: '#f43f5e' },
      ];

  const topCandidates = isDemoMode
    ? [...demoCandidates].sort((a, b) => b.overallScore - a.overallScore).slice(0, 4)
    : (dashboardStats?.top_candidates || []).map((r) => ({
        id: r.candidate_id,
        resultId: r.id,
        name: r.candidate_name,
        currentTitle: r.current_designation,
        overallScore: Math.round(r.overall_score),
        status: r.shortlist_status,
        screeningTitle: r.resume_filename,
      }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {user?.fullName?.split(' ')[0] || 'Recruiter'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            AI screening pipeline overview across active requisitions, document processing, and candidate rankings.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" onClick={() => navigate('/reports')}>
            <BarChart3 className="h-4 w-4" />
            View Reports
          </Button>
          <Button variant="primary" onClick={() => navigate('/screenings/new')}>
            <FilePlus2 className="h-4 w-4" />
            Create Screening
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Screening Sessions"
          value={totalSessions}
          subtext={`${totalCandidates} unique candidates`}
          icon={Briefcase}
        />
        <StatCard
          label="Resumes Processed"
          value={totalResumesProcessed}
          subtext={
            isDemoMode
              ? 'Synthetic cohort'
              : `${dashboardStats?.duplicate_resumes ?? 0} duplicates · ${dashboardStats?.failed_resumes ?? 0} failed`
          }
          icon={Users}
          accentClass="bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400"
        />
        <StatCard
          label="Average Match Score"
          value={`${avgScore}%`}
          subtext="Deterministic weighted rubric"
          icon={Sparkles}
          accentClass="bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400"
        />
        <StatCard
          label="Shortlisted Talent"
          value={shortlistedCount}
          subtext="Recruiter-reviewed"
          icon={CheckCircle2}
          accentClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          title="Recent Screening Sessions"
          subtitle="Click any session to inspect ranked candidates and AI scorecards"
          className="lg:col-span-2"
          bodyClassName="p-0"
          action={
            <Link
              to="/screenings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
            >
              All screenings
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3">Role / Requisition</th>
                  <th className="px-4 py-3">Resumes</th>
                  <th className="px-4 py-3">Top Match</th>
                  <th className="px-4 py-3">Shortlisted</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {screenings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-xs text-slate-500">
                      No screening sessions yet. Click Create Screening to upload a JD and resumes.
                    </td>
                  </tr>
                ) : (
                  screenings.map((scr) => {
                    const count = isDemoMode ? scr.candidates.length : scr.totalUploaded;
                    const top = isDemoMode
                      ? Math.max(...scr.candidates.map((c) => c.overallScore), 0)
                      : scr.topScore;
                    const shortlisted = isDemoMode
                      ? scr.candidates.filter((c) => c.status === 'Shortlisted').length
                      : scr.shortlistedCount;

                    return (
                      <tr key={scr.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-6 py-3.5">
                          <Link
                            to={`/screenings/${scr.id}`}
                            className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                          >
                            {scr.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {scr.department} · {scr.location}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 font-medium tabular-nums text-slate-700 dark:text-slate-300">
                          {count}
                        </td>
                        <td className="px-4 py-3.5 font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                          {top}%
                        </td>
                        <td className="px-4 py-3.5 font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                          {shortlisted}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={getStatusBadgeVariant(scr.status)}>
                            {scr.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <Link
                            to={`/screenings/${scr.id}`}
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                          >
                            Results →
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card
          title="Candidate Score Distribution"
          subtitle="AI/NLP match spread across tiers"
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis dataKey="tier" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.tier} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card
        title="Top Ranked Candidates"
        subtitle="Highest scoring applicants across recent screening sessions"
      >
        {topCandidates.length === 0 ? (
          <p className="text-xs text-slate-500">
            Upload resumes in Create Screening to populate ranked candidates.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {topCandidates.map((cand) => (
              <div
                key={cand.resultId || cand.id}
                onClick={() =>
                  isDemoMode
                    ? navigate(`/screenings/${cand.screeningId}/candidates/${cand.id}`)
                    : navigate(`/results/${cand.resultId}`)
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    isDemoMode
                      ? navigate(`/screenings/${cand.screeningId}/candidates/${cand.id}`)
                      : navigate(`/results/${cand.resultId}`);
                  }
                }}
                className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/40 p-4 transition-all hover:border-indigo-300 hover:bg-white hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {cand.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {cand.currentTitle}
                    </p>
                  </div>
                  <span className="rounded-lg bg-indigo-50 px-2 py-1 text-xs font-bold tabular-nums text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    {cand.overallScore}%
                  </span>
                </div>
                <p className="mt-2 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {cand.screeningTitle}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <Badge variant={getStatusBadgeVariant(cand.status)}>
                    {cand.status}
                  </Badge>
                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                    Inspect →
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
