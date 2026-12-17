import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import apiClient, { extractApiError } from '../services/apiClient';
import { useAuth } from './AuthContext';
import { INITIAL_SCREENINGS } from '../data/mockData';

const ScreeningContext = createContext(null);

const STATUS_FROM_API = {
  shortlisted: 'Shortlisted',
  under_review: 'Under Review',
  on_hold: 'On Hold',
  rejected: 'Rejected',
};

const STATUS_TO_API = {
  Shortlisted: 'shortlisted',
  'Under Review': 'under_review',
  'On Hold': 'on_hold',
  Rejected: 'rejected',
};

export function mapApiResultToUiCandidate(r) {
  return {
    id: r.candidate_id || r.id,
    resultId: r.id,
    resumeId: r.resume_id,
    name: r.candidate_name || 'Unknown Candidate',
    email: r.candidate_email || 'Unknown',
    phone: r.candidate?.phone || 'Unknown',
    location: r.location || 'Unknown',
    currentTitle: r.current_designation || 'Unknown',
    currentCompany: r.candidate?.experiences?.[0]?.company || 'Extracted from resume',
    yearsExperience: r.total_experience_years,
    education: r.candidate?.educations?.[0]?.degree || 'See parsed profile',
    resumeFileName: r.resume_filename || 'resume',
    sourceType: r.source_type === 'zip' ? 'zip' : 'direct',
    rank: r.rank || 0,
    overallScore: Math.round(r.overall_score ?? 0),
    status: STATUS_FROM_API[r.shortlist_status] || 'Under Review',
    scores: {
      skills: Math.round(r.required_skills_score ?? 0),
      experience: Math.round(r.experience_score ?? 0),
      education: Math.round(r.education_score ?? 0),
      preferredSkills: Math.round(r.preferred_skills_score ?? 0),
      certifications: Math.round(r.certification_score ?? 0),
      semantic: Math.round(r.semantic_similarity ?? 0),
      tfidf: Math.round(r.tfidf_similarity ?? 0),
    },
    matchedSkills: r.matched_skills || [],
    partialSkills: r.partial_skills || [],
    missingSkills: r.missing_skills || [],
    bonusSkills: r.matched_preferred_skills || [],
    aiSummary: r.explanation || '',
    evidence: r.evidence || [],
    uncertainInformation: r.uncertain_information || [],
    experienceTimeline: (r.candidate?.experiences || []).map((e) => ({
      role: e.role,
      company: e.company,
      period: e.period,
      summary: e.description,
    })),
    educations: r.candidate?.educations || [],
    certifications: r.candidate?.certifications || [],
    projects: r.candidate?.projects || [],
    achievements: r.candidate?.achievements || [],
    softSkills: r.candidate?.soft_skills || [],
    professionalSummary: r.candidate?.professional_summary || '',
    notes: r.latest_note || '',
    reviews: r.reviews || [],
    usedOcr: Boolean(r.candidate?.used_ocr),
  };
}

export function mapApiSessionToUi(s) {
  const job = s.job_details || {};
  return {
    id: s.id,
    title: s.title,
    department: job.department || 'Engineering',
    location: job.location || 'Remote',
    employmentType: job.employment_type || 'Full-time',
    experienceLevel: `${job.min_experience_years || 0}+ years`,
    status:
      s.status === 'completed'
        ? 'Completed'
        : s.status === 'processing' || s.status === 'queued'
          ? 'Processing'
          : s.status === 'completed_with_errors'
            ? 'Completed (With Errors)'
            : s.status,
    rawStatus: s.status,
    createdAt: s.created_at,
    jdFileName: job.source_filename || 'Job Description',
    jdSummary: job.summary || '',
    requiredSkills: job.required_skills || [],
    preferredSkills: job.preferred_skills || [],
    weights: s.scoring_weights || {
      required_skills: 40,
      relevant_experience: 25,
      education: 10,
      preferred_skills: 15,
      certifications: 10,
    },
    totalUploaded: s.total_uploaded || 0,
    processedCount: s.processed_count || 0,
    failedCount: s.failed_count || 0,
    duplicateCount: s.duplicate_count || 0,
    completionPercentage: s.completion_percentage || 0,
    shortlistedCount: s.shortlisted_count || 0,
    averageScore: s.average_score || 0,
    topScore: s.top_score || 0,
    candidates: [],
  };
}

export function ScreeningProvider({ children }) {
  const { isAuthenticated, isDemoMode } = useAuth();
  const [screenings, setScreenings] = useState([]);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [compareSelection, setCompareSelection] = useState({
    screeningId: null,
    candidateIds: [],
  });

  const refreshAll = useCallback(async () => {
    if (!isAuthenticated) return;
    if (isDemoMode) {
      setScreenings(INITIAL_SCREENINGS);
      setCompareSelection((prev) =>
        prev.screeningId
          ? prev
          : {
              screeningId: INITIAL_SCREENINGS[0]?.id || null,
              candidateIds: INITIAL_SCREENINGS[0]?.candidates?.slice(0, 3).map((c) => c.id) || [],
            }
      );
      return;
    }

    setLoading(true);
    try {
      const [sessRes, statsRes] = await Promise.all([
        apiClient.get('/screenings/'),
        apiClient.get('/screenings/dashboard/stats/'),
      ]);
      const items = (sessRes.data.results || sessRes.data || []).map(mapApiSessionToUi);
      setScreenings(items);
      setDashboardStats(statsRes.data);
      setCompareSelection((prev) => {
        if (prev.screeningId && items.some((s) => s.id === prev.screeningId)) return prev;
        return { screeningId: items[0]?.id || null, candidateIds: [] };
      });
    } catch {
      // Keep current state cleanly on transient failure
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isDemoMode]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const extractJobPreview = async ({ file, rawText, title }) => {
    if (isDemoMode) {
      throw new Error('JD extraction API requires a live backend session. Sign in with a real account.');
    }
    const form = new FormData();
    if (file) form.append('file', file);
    if (rawText) form.append('raw_text', rawText);
    if (title) form.append('title', title);
    const res = await apiClient.post('/jobs/extract/', form);
    return res.data;
  };

  const createJobAndScreening = async ({
    jobPayload,
    jdFile,
    sessionTitle,
    scoringWeights,
    resumeFiles,
    zipFiles,
    onUploadProgress,
  }) => {
    if (isDemoMode) {
      throw new Error('Backend upload is unavailable in offline Demo Mode. Please start the Django backend and register/sign in.');
    }

    // 1. Create JobDescription
    const jobForm = new FormData();
    jobForm.append('title', jobPayload.title);
    jobForm.append('department', jobPayload.department || 'Engineering');
    jobForm.append('location', jobPayload.location || 'Remote');
    jobForm.append('employment_type', jobPayload.employment_type || 'Full-time');
    jobForm.append('raw_text', jobPayload.raw_text || '');
    jobForm.append('summary', jobPayload.summary || '');
    jobForm.append('min_experience_years', String(jobPayload.min_experience_years ?? 0));
    jobForm.append('required_skills', JSON.stringify(jobPayload.required_skills || []));
    jobForm.append('preferred_skills', JSON.stringify(jobPayload.preferred_skills || []));
    jobForm.append('education_requirements', JSON.stringify(jobPayload.education_requirements || []));
    jobForm.append('certifications', JSON.stringify(jobPayload.certifications || []));
    if (jdFile) {
      jobForm.append('file', jdFile);
    }

    const jobRes = await apiClient.post('/jobs/', jobForm);

    // 2. Create ScreeningSession
    const sessRes = await apiClient.post('/screenings/', {
      title: sessionTitle || jobPayload.title,
      job: jobRes.data.id,
      scoring_weights: scoringWeights,
    });
    const sessionId = sessRes.data.id;

    // 3. Upload Resumes in chunks of up to 100 files so 100-500 files upload reliably
    const chunkSize = 100;
    const totalChunks = Math.max(1, Math.ceil(resumeFiles.length / chunkSize));
    let totalAccepted = 0;
    let totalDuplicates = 0;
    const allRejected = [];

    for (let i = 0; i < totalChunks; i += 1) {
      const slice = resumeFiles.slice(i * chunkSize, (i + 1) * chunkSize);
      const batchForm = new FormData();
      slice.forEach((f) => batchForm.append('files', f));
      if (i === 0) {
        zipFiles.forEach((zf) => batchForm.append('zip_files', zf));
      }
      const isLast = i === totalChunks - 1;
      batchForm.append('auto_start', isLast ? 'true' : 'false');

      const uploadRes = await apiClient.post(
        `/resumes/sessions/${sessionId}/upload/`,
        batchForm,
        {
          timeout: 180000,
          onUploadProgress: (evt) => {
            if (onUploadProgress && evt.total) {
              const chunkPct = evt.loaded / evt.total;
              const overallPct = Math.round(((i + chunkPct) / totalChunks) * 100);
              onUploadProgress(overallPct);
            }
          },
        }
      );

      totalAccepted += uploadRes.data.accepted_count || 0;
      totalDuplicates += uploadRes.data.duplicate_count || 0;
      if (uploadRes.data.rejected_files?.length) {
        allRejected.push(...uploadRes.data.rejected_files);
      }
    }

    await refreshAll();
    return {
      sessionId,
      acceptedCount: totalAccepted,
      duplicateCount: totalDuplicates,
      rejectedFiles: allRejected,
    };
  };

  const fetchSessionStatus = async (sessionId) => {
    if (isDemoMode) return null;
    const res = await apiClient.get(`/screenings/${sessionId}/status/`);
    return res.data;
  };

  const fetchSessionResults = async (sessionId, params = {}) => {
    if (isDemoMode) {
      const demo = screenings.find((s) => s.id === sessionId) || INITIAL_SCREENINGS[0];
      return {
        count: demo?.candidates?.length || 0,
        results: demo?.candidates || [],
        session: demo,
      };
    }
    const [sessRes, resRes] = await Promise.all([
      apiClient.get(`/screenings/${sessionId}/`),
      apiClient.get(`/screenings/${sessionId}/results/`, { params }),
    ]);
    return {
      count: resRes.data.count ?? (resRes.data.results?.length || 0),
      next: resRes.data.next,
      previous: resRes.data.previous,
      results: (resRes.data.results || resRes.data || []).map(mapApiResultToUiCandidate),
      session: mapApiSessionToUi(sessRes.data),
    };
  };

  const fetchCandidateResultDetail = async (resultId) => {
    if (isDemoMode) {
      for (const s of INITIAL_SCREENINGS) {
        const found = s.candidates.find((c) => c.id === resultId || c.resultId === resultId);
        if (found) return { candidate: found, screening: s };
      }
      return null;
    }
    const res = await apiClient.get(`/screenings/results/${resultId}/`);
    return {
      candidate: mapApiResultToUiCandidate(res.data),
      screeningId: res.data.screening_session,
    };
  };

  const updateCandidateStatus = async (screeningId, resultOrCandId, statusLabel, notes = '') => {
    if (isDemoMode) {
      setScreenings((prev) =>
        prev.map((scr) =>
          scr.id !== screeningId
            ? scr
            : {
                ...scr,
                candidates: scr.candidates.map((c) =>
                  c.id === resultOrCandId ? { ...c, status: statusLabel, notes: notes || c.notes } : c
                ),
              }
        )
      );
      return;
    }
    const decision = STATUS_TO_API[statusLabel] || 'under_review';
    await apiClient.post(`/screenings/results/${resultOrCandId}/review/`, {
      decision,
      notes,
    });
    await refreshAll();
  };

  const fetchCompareCandidates = async (screeningId, candidateIds) => {
    if (isDemoMode) {
      const scr = screenings.find((s) => s.id === screeningId) || INITIAL_SCREENINGS[0];
      const list = scr.candidates.filter((c) => candidateIds.includes(c.id));
      return list.length >= 2 ? list : scr.candidates.slice(0, 3);
    }
    const params = candidateIds?.length ? { candidate_ids: candidateIds.join(',') } : {};
    const res = await apiClient.get(`/screenings/${screeningId}/compare/`, { params });
    return (res.data || []).map(mapApiResultToUiCandidate);
  };

  const downloadSessionReport = async (sessionId, format) => {
    const res = await apiClient.get(`/reports/sessions/${sessionId}/export/${format}/`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `recruitai-screening-${sessionId}.${format}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const downloadCandidatePdf = async (resultId) => {
    const res = await apiClient.get(`/reports/candidates/${resultId}/pdf/`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `candidate-evaluation-${resultId}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const toggleCompareCandidate = (screeningId, candidateId) => {
    setCompareSelection((prev) => {
      const same = prev.screeningId === screeningId;
      const ids = same ? prev.candidateIds : [];
      if (ids.includes(candidateId)) {
        return { screeningId, candidateIds: ids.filter((id) => id !== candidateId) };
      }
      if (ids.length >= 4) {
        return { screeningId, candidateIds: [...ids.slice(1), candidateId] };
      }
      return { screeningId, candidateIds: [...ids, candidateId] };
    });
  };

  const setCompareList = (screeningId, candidateIds) => {
    setCompareSelection({ screeningId, candidateIds: candidateIds.slice(0, 4) });
  };

  return (
    <ScreeningContext.Provider
      value={{
        screenings,
        dashboardStats,
        loading,
        compareSelection,
        refreshAll,
        extractJobPreview,
        createJobAndScreening,
        fetchSessionStatus,
        fetchSessionResults,
        fetchCandidateResultDetail,
        updateCandidateStatus,
        fetchCompareCandidates,
        downloadSessionReport,
        downloadCandidatePdf,
        toggleCompareCandidate,
        setCompareList,
        extractApiError,
      }}
    >
      {children}
    </ScreeningContext.Provider>
  );
}

export function useScreenings() {
  const ctx = useContext(ScreeningContext);
  if (!ctx) throw new Error('useScreenings must be used inside a ScreeningProvider');
  return ctx;
}
