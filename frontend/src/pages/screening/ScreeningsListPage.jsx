import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  FilePlus2,
  Search,
  Briefcase,
  Calendar,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { useScreenings } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/common/Card';
import Badge, { getStatusBadgeVariant } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';

export default function ScreeningsListPage() {
  const { screenings } = useScreenings();
  const { isDemoMode } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [departmentFilter, setDepartmentFilter] = useState('All');

  const departments = useMemo(() => {
    const unique = Array.from(new Set(screenings.map((s) => s.department)));
    return ['All', ...unique];
  }, [screenings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return screenings.filter((s) => {
      const deptOk =
        departmentFilter === 'All' || s.department === departmentFilter;
      const queryOk =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.requiredSkills.some((sk) => sk.toLowerCase().includes(q));
      return deptOk && queryOk;
    });
  }, [screenings, search, departmentFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Screening Campaigns
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Browse all job descriptions, uploaded resume batches, and candidate rankings.
          </p>
        </div>

        <Button variant="primary" onClick={() => navigate('/screenings/new')}>
          <FilePlus2 className="h-4 w-4" />
          New Screening
        </Button>
      </div>

      {/* Filters */}
      <Card bodyClassName="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by role title, department, or skill..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept === 'All' ? 'All Departments' : dept}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* Screening Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No matching screening campaigns"
          description="Try clearing your search filters or launch a new AI screening campaign."
          actionLabel="Create Screening"
          onAction={() => navigate('/screenings/new')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((scr) => {
            const resumeCount = isDemoMode
              ? scr.candidates.length
              : (scr.totalUploaded ?? scr.candidates.length);
            const topScore = isDemoMode
              ? Math.max(...scr.candidates.map((c) => c.overallScore), 0)
              : (scr.topScore ?? 0);
            const shortlistedCount = isDemoMode
              ? scr.candidates.filter((c) => c.status === 'Shortlisted').length
              : (scr.shortlistedCount ?? 0);

            return (
              <Card key={scr.id} className="flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        to={`/screenings/${scr.id}`}
                        className="text-base font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {scr.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {scr.department} · {scr.location} · {scr.experienceLevel}
                      </p>
                    </div>
                    <Badge variant={getStatusBadgeVariant(scr.status)}>
                      {scr.status}
                    </Badge>
                  </div>

                  <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {scr.jdSummary}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {scr.requiredSkills.slice(0, 6).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/60">
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Resumes
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {resumeCount}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Top Match
                      </span>
                      <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                        {topScore}%
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Shortlisted
                      </span>
                      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        {shortlistedCount}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5" />
                      {scr.jdFileName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {new Date(scr.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <Link
                    to={`/screenings/${scr.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    View Candidates
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
