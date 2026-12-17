import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Download,
  Printer,
  FileSpreadsheet,
  FileText,
  Users,
  CheckCircle2,
  TrendingUp,
  Award,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useScreenings, mapApiResultToUiCandidate } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../services/apiClient';
import Card from '../../components/common/Card';
import StatCard from '../../components/common/StatCard';
import Button from '../../components/common/Button';
import Badge, { getStatusBadgeVariant } from '../../components/common/Badge';

export default function ReportsPage() {
  const { screenings, downloadSessionReport, extractApiError } = useScreenings();
  const { isDemoMode } = useAuth();
  const [searchParams] = useSearchParams();

  const [selectedSessionId, setSelectedSessionId] = useState(
    searchParams.get('screening') || screenings[0]?.id || ''
  );
  const [reportSummary, setReportSummary] = useState(null);

  useEffect(() => {
    if (!selectedSessionId && screenings[0]?.id) {
      setSelectedSessionId(screenings[0].id);
    }
  }, [screenings, selectedSessionId]);

  useEffect(() => {
    if (!selectedSessionId) return;
    if (isDemoMode) {
      const scr = screenings.find((s) => s.id === selectedSessionId) || screenings[0];
      if (!scr) return;
      const cands = scr.candidates || [];
      const counts = {};
      cands.forEach((c) => c.missingSkills.forEach((sk) => { counts[sk] = (counts[sk] || 0) + 1; }));
      setReportSummary({
        total_candidates: cands.length,
        shortlisted_count: cands.filter((c) => c.status === 'Shortlisted').length,
        average_score: cands.length
          ? Math.round(cands.reduce((s, c) => s + c.overallScore, 0) / cands.length)
          : 0,
        top_score: cands.length ? Math.max(...cands.map((c) => c.overallScore)) : 0,
        skill_gaps: Object.entries(counts).map(([skill, missing_count]) => ({ skill, missing_count })),
        candidates: cands,
      });
      return;
    }

    apiClient
      .get(`/reports/sessions/${selectedSessionId}/summary/`)
      .then((res) => {
        setReportSummary({
          ...res.data,
          candidates: (res.data.ranked_candidates || []).map(mapApiResultToUiCandidate),
        });
      })
      .catch(() => {});
  }, [selectedSessionId, isDemoMode, screenings]);

  const handleDownload = async (fmt) => {
    if (!selectedSessionId) return;
    if (isDemoMode) {
      toast.error('Server-generated PDF/Excel exports require a live backend session.');
      return;
    }
    try {
      await downloadSessionReport(selectedSessionId, fmt);
      toast.success(`Exported ${fmt.toUpperCase()} report`);
    } catch (err) {
      toast.error(extractApiError(err, `Failed to export ${fmt}`));
    }
  };

  const candidates = reportSummary?.candidates || [];
  const skillGaps = reportSummary?.skill_gaps || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Screening Reports & Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time database screening summaries, skill gap analytics, and PDF / Excel / CSV exports.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <select
            aria-label="Report scope"
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {screenings.map((scr) => (
              <option key={scr.id} value={scr.id}>
                {scr.title}
              </option>
            ))}
          </select>

          <Button variant="secondary" size="sm" onClick={() => handleDownload('csv')}>
            <Download className="h-4 w-4" />
            CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleDownload('xlsx')}>
            <FileSpreadsheet className="h-4 w-4" />
            Excel (.xlsx)
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleDownload('pdf')}>
            <FileText className="h-4 w-4" />
            PDF
          </Button>
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Evaluated Candidates" value={reportSummary?.total_candidates ?? 0} icon={Users} />
        <StatCard
          label="Shortlisted"
          value={reportSummary?.shortlisted_count ?? 0}
          icon={CheckCircle2}
          accentClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
        />
        <StatCard
          label="Average Score"
          value={`${reportSummary?.average_score ?? 0}%`}
          icon={TrendingUp}
          accentClass="bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400"
        />
        <StatCard
          label="Top Candidate Score"
          value={`${reportSummary?.top_score ?? 0}%`}
          icon={Award}
          accentClass="bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
        />
      </div>

      <Card title="Skill Gap Analysis" subtitle="Most frequently missing required skills across candidate cohort">
        {skillGaps.length === 0 ? (
          <p className="text-xs text-slate-500">No missing skill gaps recorded in this session.</p>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillGaps} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <XAxis dataKey="skill" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="missing_count" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card title="Ranked Candidate Scorecard Ledger" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-6 py-3">Rank</th>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Overall</th>
                <th className="px-4 py-3">Tech Skills</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {candidates.map((c, idx) => (
                <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-6 py-3 font-bold">#{c.rank || idx + 1}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{c.name}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{c.currentTitle}</td>
                  <td className="px-4 py-3 font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{c.overallScore}%</td>
                  <td className="px-4 py-3 tabular-nums">{c.scores.skills}%</td>
                  <td className="px-6 py-3">
                    <Badge variant={getStatusBadgeVariant(c.status)}>{c.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
