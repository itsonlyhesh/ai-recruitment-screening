import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  GraduationCap,
  Briefcase,
  FileText,
  Download,
  GitCompare,
  Save,
  Award,
  AlertTriangle,
} from 'lucide-react';
import { useScreenings } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../services/apiClient';
import Card from '../../components/common/Card';
import Badge, { getStatusBadgeVariant } from '../../components/common/Badge';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import ScoreBreakdownChart from '../../components/screening/ScoreBreakdownChart';
import SkillMatchMatrix from '../../components/screening/SkillMatchMatrix';
import { getScoreTier } from '../../services/screeningService';

export default function CandidateDetailPage() {
  const { id, candidateId, resultId } = useParams();
  const navigate = useNavigate();
  const { isDemoMode } = useAuth();
  const {
    screenings,
    compareSelection,
    toggleCompareCandidate,
    updateCandidateStatus,
    fetchCandidateResultDetail,
    downloadCandidatePdf,
    extractApiError,
  } = useScreenings();

  const [candidate, setCandidate] = useState(null);
  const [screeningId, setScreeningId] = useState(id || null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const targetId = resultId || candidateId;
    setLoading(true);
    fetchCandidateResultDetail(targetId)
      .then((res) => {
        if (!active || !res) return;
        setCandidate(res.candidate);
        setScreeningId(res.screeningId || res.screening?.id || id);
        setNotes(res.candidate.notes || '');
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, candidateId, resultId, fetchCandidateResultDetail]);

  if (loading) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading candidate profile...</p>;
  }

  if (!candidate) {
    return (
      <EmptyState
        icon={FileText}
        title="Candidate profile not found"
        description="The requested candidate record could not be loaded."
        actionLabel="Back to Screenings"
        onAction={() => navigate('/screenings')}
      />
    );
  }

  const activeScreening = screenings.find((s) => s.id === screeningId);
  const tier = getScoreTier(candidate.overallScore);
  const isCompared =
    compareSelection.screeningId === screeningId &&
    compareSelection.candidateIds.includes(candidate.id);

  const handleSaveReview = async (nextStatus = candidate.status) => {
    try {
      await updateCandidateStatus(screeningId, candidate.resultId || candidate.id, nextStatus, notes);
      setCandidate((prev) => ({ ...prev, status: nextStatus, notes }));
      toast.success('Recruiter review saved');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save review'));
    }
  };

  const handleSignedResumeDownload = async () => {
    if (isDemoMode || !candidate.resumeId) {
      toast.error('Original resume download is available with a live backend session.');
      return;
    }
    try {
      const res = await apiClient.get(`/resumes/${candidate.resumeId}/download-link/`);
      window.open(res.data.download_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to obtain signed download URL'));
    }
  };

  return (
    <div className="space-y-6">
      <Link
        to={screeningId ? `/screenings/${screeningId}` : '/screenings'}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to screening results
      </Link>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {candidate.name}
              </h1>
              <Badge variant={getStatusBadgeVariant(candidate.status)}>{candidate.status}</Badge>
              <Badge variant={getStatusBadgeVariant(tier)}>{tier}</Badge>
              {candidate.usedOcr && <Badge variant="info">OCR Processed</Badge>}
            </div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {candidate.currentTitle} · {candidate.currentCompany}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{candidate.email}</span>
              <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{candidate.phone}</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{candidate.location}</span>
              <span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" />{candidate.resumeFileName}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-5 py-3 text-center dark:border-indigo-900 dark:bg-indigo-950/60">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Overall Match
              </span>
              <span className="text-3xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                {candidate.overallScore}%
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <select
                aria-label="Candidate pipeline status"
                value={candidate.status}
                onChange={(e) => handleSaveReview(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="Shortlisted">Shortlisted</option>
                <option value="Under Review">Under Review</option>
                <option value="On Hold">On Hold</option>
                <option value="Rejected">Rejected</option>
              </select>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant={isCompared ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => toggleCompareCandidate(screeningId, candidate.id)}
                >
                  <GitCompare className="h-3.5 w-3.5" />
                  {isCompared ? 'Comparing' : 'Compare'}
                </Button>
                {!isDemoMode && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => downloadCandidatePdf(candidate.resultId)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Eval PDF
                    </Button>
                    <Button variant="secondary" size="sm" onClick={handleSignedResumeDownload}>
                      <FileText className="h-3.5 w-3.5" />
                      Resume
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Matching Explanation & Professional Summary">
            {candidate.professionalSummary && (
              <p className="mb-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {candidate.professionalSummary}
              </p>
            )}
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs leading-relaxed text-slate-800 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-slate-200">
              <strong className="block text-indigo-700 dark:text-indigo-300">Scoring Rationale:</strong>
              {candidate.aiSummary}
            </div>

            {candidate.uncertainInformation?.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4" />
                  Missing / Uncertain Information (Never Invented)
                </p>
                <ul className="mt-1.5 space-y-1">
                  {candidate.uncertainInformation.map((u) => (
                    <li key={u}>• {u}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="Skill Alignment & Evidence From Resume">
            <SkillMatchMatrix
              matchedSkills={candidate.matchedSkills}
              missingSkills={candidate.missingSkills}
              bonusSkills={candidate.bonusSkills}
            />

            {candidate.evidence?.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Direct Evidence Snippets
                </h4>
                <div className="space-y-2">
                  {candidate.evidence.slice(0, 8).map((ev, i) => (
                    <div
                      key={`${ev.skill}-${i}`}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                    >
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {ev.skill} ({ev.type === 'project_exposure' ? 'Project Exposure' : 'Work Experience'}):
                      </span>{' '}
                      <span className="text-slate-600 dark:text-slate-300">{ev.snippet}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card title="Employment History, Projects & Achievements">
            <div className="space-y-4">
              {candidate.experienceTimeline?.length > 0 ? (
                candidate.experienceTimeline.map((exp, idx) => (
                  <div key={idx} className="border-l-2 border-indigo-200 pl-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {exp.role} · <span className="text-indigo-600 dark:text-indigo-400">{exp.company}</span>
                      </h4>
                      <span className="text-xs text-slate-500">{exp.period}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {exp.summary}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No structured employment timeline extracted.</p>
              )}

              {candidate.projects?.length > 0 && (
                <div className="pt-2">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Projects</h4>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {candidate.projects.map((p, idx) => (
                      <li key={idx}>• {p}</li>
                    ))}
                  </ul>
                </div>
              )}

              {candidate.achievements?.length > 0 && (
                <div className="pt-2">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Achievements</h4>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {candidate.achievements.map((a, idx) => (
                      <li key={idx}>• {a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Weighted Score Breakdown">
            <ScoreBreakdownChart scores={candidate.scores} weights={activeScreening?.weights} />
          </Card>

          <Card title="Credentials & Metadata">
            <dl className="space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <dt className="flex items-center gap-1.5 text-slate-500"><Briefcase className="h-3.5 w-3.5" />Experience</dt>
                <dd className="font-semibold">
                  {candidate.yearsExperience !== null && candidate.yearsExperience !== undefined
                    ? `${candidate.yearsExperience} years`
                    : 'Unknown'}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <dt className="flex items-center gap-1.5 text-slate-500"><GraduationCap className="h-3.5 w-3.5" />Education</dt>
                <dd className="max-w-[180px] text-right font-semibold break-words">{candidate.education}</dd>
              </div>
              <div className="flex items-start justify-between">
                <dt className="flex items-center gap-1.5 text-slate-500"><Award className="h-3.5 w-3.5" />Certifications</dt>
                <dd className="max-w-[180px] text-right font-semibold">
                  {candidate.certifications?.length
                    ? candidate.certifications.map((c) => c.name).join(', ')
                    : 'None detected'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card title="Recruiter Notes">
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record interview notes or hiring manager feedback..."
              className="w-full rounded-lg border border-slate-300 p-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="mt-3 flex justify-end">
              <Button variant="primary" size="sm" onClick={() => handleSaveReview(candidate.status)}>
                <Save className="h-3.5 w-3.5" />
                Save Review
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
