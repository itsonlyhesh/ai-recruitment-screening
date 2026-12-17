import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import JSZip from 'jszip';
import toast from 'react-hot-toast';
import {
  Sparkles,
  FileText,
  FileArchive,
  Users,
  Plus,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Wand2,
} from 'lucide-react';
import { useScreenings } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import FileDropzone, { formatBytes } from '../../components/common/FileDropzone';
import Badge from '../../components/common/Badge';
import ProgressBar from '../../components/common/ProgressBar';

const RESUME_EXTENSIONS = [
  '.pdf', '.doc', '.docx', '.txt', '.rtf',
  '.xls', '.xlsx', '.csv', '.ppt', '.pptx',
  '.html', '.htm', '.jpg', '.jpeg', '.png',
];

export default function CreateScreeningPage() {
  const { extractJobPreview, createJobAndScreening, extractApiError } = useScreenings();
  const { isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [location, setLocation] = useState('Remote');
  const [employmentType, setEmploymentType] = useState('Full-time');
  const [minExperience, setMinExperience] = useState(3);
  const [summary, setSummary] = useState('');

  // JD State
  const [jdFiles, setJdFiles] = useState([]);
  const [jdText, setJdText] = useState('');
  const [extractingJd, setExtractingJd] = useState(false);

  // Editable Extracted Requirements
  const [requiredSkills, setRequiredSkills] = useState(['Python', 'React', 'PostgreSQL', 'Docker', 'AWS']);
  const [preferredSkills, setPreferredSkills] = useState(['Celery', 'Redis']);
  const [educationReqs, setEducationReqs] = useState([]);
  const [certifications, setCertifications] = useState([]);
  const [reqSkillInput, setReqSkillInput] = useState('');
  const [prefSkillInput, setPrefSkillInput] = useState('');

  // Resumes & ZIP
  const [resumeFiles, setResumeFiles] = useState([]);
  const [zipFiles, setZipFiles] = useState([]);
  const [zipInspection, setZipInspection] = useState({
    validEntries: [],
    skippedEntries: [],
    inspecting: false,
    error: '',
  });

  // 5-criterion configurable scoring weights
  const [weights, setWeights] = useState({
    required_skills: 40,
    relevant_experience: 25,
    education: 10,
    preferred_skills: 15,
    certifications: 10,
  });

  const [submitError, setSubmitError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const totalWeight = Object.values(weights).reduce((s, v) => s + Number(v || 0), 0);
  const totalQueuedResumes = resumeFiles.length + zipInspection.validEntries.length;

  const handleAddSkill = (list, setList, input, setInput) => {
    const cleaned = input.trim();
    if (!cleaned) return;
    if (!list.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setList((prev) => [...prev, cleaned]);
    }
    setInput('');
  };

  const handleExtractJd = async () => {
    if (jdFiles.length === 0 && !jdText.trim()) {
      toast.error('Upload a JD file or paste JD text first.');
      return;
    }
    if (isDemoMode) {
      toast.error('JD extraction requires a live backend account.');
      return;
    }
    setExtractingJd(true);
    try {
      const parsed = await extractJobPreview({
        file: jdFiles[0],
        rawText: jdText,
        title,
      });
      if (parsed.title && !title.trim()) setTitle(parsed.title);
      if (parsed.summary) setSummary(parsed.summary);
      if (parsed.raw_text && !jdText.trim()) setJdText(parsed.raw_text);
      if (parsed.required_skills?.length) setRequiredSkills(parsed.required_skills);
      if (parsed.preferred_skills?.length) setPreferredSkills(parsed.preferred_skills);
      if (parsed.min_experience_years !== undefined) setMinExperience(parsed.min_experience_years);
      if (parsed.education_requirements) setEducationReqs(parsed.education_requirements);
      if (parsed.certifications) setCertifications(parsed.certifications);
      toast.success('JD requirements extracted — review and edit below before screening.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to extract JD requirements'));
    } finally {
      setExtractingJd(false);
    }
  };

  const handleMultipleResumesSelected = (incoming) => {
    setResumeFiles((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const unique = incoming.filter((f) => !existingKeys.has(`${f.name}-${f.size}`));
      return [...prev, ...unique].slice(0, 500);
    });
  };

  const handleZipSelected = async (incoming) => {
    const zipFile = incoming[0];
    if (!zipFile) return;

    setZipFiles([zipFile]);
    setZipInspection({ validEntries: [], skippedEntries: [], inspecting: true, error: '' });

    try {
      const zip = await JSZip.loadAsync(zipFile);
      const validEntries = [];
      const skippedEntries = [];

      zip.forEach((relativePath, entry) => {
        if (entry.dir || relativePath.startsWith('__MACOSX/')) return;
        const fileName = relativePath.split('/').pop();
        if (!fileName || fileName.startsWith('.')) return;

        const ext = `.${fileName.split('.').pop()?.toLowerCase()}`;
        if (RESUME_EXTENSIONS.includes(ext)) {
          validEntries.push({
            name: fileName,
            path: relativePath,
            size: entry._data?.uncompressedSize || 0,
          });
        } else {
          skippedEntries.push(fileName);
        }
      });

      setZipInspection({
        validEntries,
        skippedEntries,
        inspecting: false,
        error:
          validEntries.length === 0
            ? 'No supported resume formats found inside this ZIP archive.'
            : '',
      });
    } catch {
      setZipInspection({
        validEntries: [],
        skippedEntries: [],
        inspecting: false,
        error: 'Unable to read this ZIP archive. Ensure it is a valid .zip file.',
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!title.trim()) {
      setSubmitError('Please enter a Job Title.');
      return;
    }
    if (jdFiles.length === 0 && !jdText.trim()) {
      setSubmitError('Upload a Job Description file or paste JD text.');
      return;
    }
    if (totalQueuedResumes === 0) {
      setSubmitError('Upload at least one resume or a ZIP archive containing resumes.');
      return;
    }
    if (totalWeight !== 100) {
      setSubmitError(`Scoring weights must total 100% (currently ${totalWeight}%).`);
      return;
    }
    if (isDemoMode) {
      setSubmitError('Demo Mode is read-only. Sign out and register/login to run real backend screening.');
      return;
    }

    setIsProcessing(true);
    setUploadProgress(5);
    try {
      const result = await createJobAndScreening({
        jobPayload: {
          title: title.trim(),
          department,
          location,
          employment_type: employmentType,
          min_experience_years: Number(minExperience) || 0,
          summary,
          raw_text: jdText,
          required_skills: requiredSkills,
          preferred_skills: preferredSkills,
          education_requirements: educationReqs,
          certifications,
        },
        jdFile: jdFiles[0] || null,
        sessionTitle: title.trim(),
        scoringWeights: weights,
        resumeFiles,
        zipFiles,
        onUploadProgress: setUploadProgress,
      });

      toast.success(
        `Queued ${result.acceptedCount} resume(s)` +
          (result.duplicateCount ? ` (${result.duplicateCount} duplicate skipped)` : '')
      );
      if (result.rejectedFiles?.length) {
        toast.error(`${result.rejectedFiles.length} file(s) failed validation`);
      }
      navigate(`/screenings/${result.sessionId}`);
    } catch (err) {
      setSubmitError(extractApiError(err, 'Failed to launch screening session.'));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Create New AI Screening Session
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Upload a Job Description, extract and refine requirements, and ingest up to 500 resumes or ZIP archives.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title="1. Job Description & Requirement Extraction"
            subtitle="Upload a JD file or paste text, then click Extract Requirements to edit parsed fields"
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={extractingJd}
                onClick={handleExtractJd}
              >
                {extractingJd ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4 text-indigo-600" />}
                Extract JD Requirements
              </Button>
            }
          >
            <div className="space-y-4">
              <FileDropzone
                id="jd-upload"
                label="Upload JD Document"
                helperText="Supports PDF, DOC, DOCX, TXT, RTF, HTML (up to 15 MB)"
                accept=".pdf,.doc,.docx,.txt,.rtf,.html,.htm"
                allowedExtensions={['.pdf', '.doc', '.docx', '.txt', '.rtf', '.html', '.htm']}
                multiple={false}
                maxSizeMb={15}
                files={jdFiles}
                onFilesSelected={setJdFiles}
                onRemoveFile={() => setJdFiles([])}
              />

              <div>
                <label htmlFor="jd-text" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Or Paste Job Description Text
                </label>
                <textarea
                  id="jd-text"
                  rows={5}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste full JD responsibilities, minimum experience, required skills, education, and preferred skills..."
                  className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="job-title" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Job Title *
                  </label>
                  <input
                    id="job-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Senior Full-Stack Engineer (React & Python)"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="department" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Department
                  </label>
                  <input
                    id="department"
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="min-exp" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Minimum Experience (Years)
                  </label>
                  <input
                    id="min-exp"
                    type="number"
                    min="0"
                    max="30"
                    step="0.5"
                    value={minExperience}
                    onChange={(e) => setMinExperience(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="location" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Location / Work Mode
                  </label>
                  <input
                    id="location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="employment-type" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Employment Type
                  </label>
                  <select
                    id="employment-type"
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Part-time">Part-time</option>
                  </select>
                </div>

                {/* Required Skills Editor */}
                <div className="sm:col-span-2">
                  <label htmlFor="req-skill-input" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Required Technical Skills
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="req-skill-input"
                      type="text"
                      value={reqSkillInput}
                      onChange={(e) => setReqSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSkill(requiredSkills, setRequiredSkills, reqSkillInput, setReqSkillInput);
                        }
                      }}
                      placeholder="Add required skill..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleAddSkill(requiredSkills, setRequiredSkills, reqSkillInput, setReqSkillInput)}
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {requiredSkills.map((sk) => (
                      <span
                        key={sk}
                        className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800"
                      >
                        {sk}
                        <button
                          type="button"
                          onClick={() => setRequiredSkills((p) => p.filter((x) => x !== sk))}
                          aria-label={`Remove ${sk}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Preferred Skills Editor */}
                <div className="sm:col-span-2">
                  <label htmlFor="pref-skill-input" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Preferred / Bonus Skills
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="pref-skill-input"
                      type="text"
                      value={prefSkillInput}
                      onChange={(e) => setPrefSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSkill(preferredSkills, setPreferredSkills, prefSkillInput, setPrefSkillInput);
                        }
                      }}
                      placeholder="Add preferred skill..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleAddSkill(preferredSkills, setPreferredSkills, prefSkillInput, setPrefSkillInput)}
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {preferredSkills.map((sk) => (
                      <span
                        key={sk}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                      >
                        {sk}
                        <button
                          type="button"
                          onClick={() => setPreferredSkills((p) => p.filter((x) => x !== sk))}
                          aria-label={`Remove preferred ${sk}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <Card
            title="2. Candidate Resume Batch Ingestion (100–500 Resumes)"
            subtitle="Supports PDF, DOC, DOCX, TXT, RTF, XLS/XLSX, CSV, PPT/PPTX, HTML, JPG/PNG (OCR), and ZIP archives"
          >
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <FileDropzone
                id="multi-resume-upload"
                label="Multiple Resumes (Up to 500)"
                helperText="Drop individual files or select up to 500 resumes"
                accept={RESUME_EXTENSIONS.join(',')}
                allowedExtensions={RESUME_EXTENSIONS}
                multiple={true}
                maxSizeMb={15}
                files={resumeFiles}
                onFilesSelected={handleMultipleResumesSelected}
                onRemoveFile={(idx) => setResumeFiles((p) => p.filter((_, i) => i !== idx))}
              />

              <div className="space-y-3">
                <FileDropzone
                  id="zip-resume-upload"
                  label="Bulk ZIP Archive Upload"
                  helperText="Upload a .zip archive containing candidate resumes"
                  accept=".zip"
                  allowedExtensions={['.zip']}
                  multiple={false}
                  variant="zip"
                  maxSizeMb={150}
                  files={zipFiles}
                  onFilesSelected={handleZipSelected}
                  onRemoveFile={() => {
                    setZipFiles([]);
                    setZipInspection({ validEntries: [], skippedEntries: [], inspecting: false, error: '' });
                  }}
                />

                {zipInspection.inspecting && (
                  <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Inspecting ZIP archive contents...
                  </div>
                )}

                {zipInspection.error && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{zipInspection.error}</span>
                  </div>
                )}

                {zipInspection.validEntries.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      <span className="inline-flex items-center gap-1.5">
                        <FileArchive className="h-4 w-4" />
                        Verified {zipInspection.validEntries.length} resumes in ZIP
                      </span>
                      <Badge variant="success">Ready</Badge>
                    </div>
                    <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-[11px] text-emerald-900 dark:text-emerald-200">
                      {zipInspection.validEntries.slice(0, 50).map((entry) => (
                        <li key={entry.path} className="flex items-center justify-between truncate">
                          <span className="truncate">{entry.name}</span>
                          <span className="ml-2 shrink-0">{formatBytes(entry.size)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Right Col: Configurable Scoring Weights & Launch */}
        <div className="space-y-6">
          <Card title="Scoring Weights (Must Total 100%)" subtitle="Deterministic weighted criteria">
            <div className="space-y-4">
              {[
                { key: 'required_skills', label: 'Required Technical Skills' },
                { key: 'relevant_experience', label: 'Relevant Experience' },
                { key: 'education', label: 'Education' },
                { key: 'preferred_skills', label: 'Preferred Skills' },
                { key: 'certifications', label: 'Certifications' },
              ].map((item) => (
                <div key={item.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor={`weight-${item.key}`} className="font-medium text-slate-700 dark:text-slate-300">
                      {item.label}
                    </label>
                    <span className="font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                      {weights[item.key]}%
                    </span>
                  </div>
                  <input
                    id={`weight-${item.key}`}
                    type="range"
                    min="0"
                    max="70"
                    step="5"
                    value={weights[item.key]}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-indigo-600"
                  />
                </div>
              ))}

              <div
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold ${
                  totalWeight === 100
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                <span>Total Weight</span>
                <span>{totalWeight}%</span>
              </div>
            </div>
          </Card>

          <Card title="Screening Launch Summary">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <FileText className="h-4 w-4" />
                  JD Document
                </span>
                <span className="max-w-[160px] truncate font-medium text-slate-800 dark:text-slate-200">
                  {jdFiles[0]?.name || (jdText.trim() ? 'Pasted JD Text' : 'Not added')}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Users className="h-4 w-4" />
                  Individual Resumes
                </span>
                <span className="font-semibold text-slate-900 dark:text-white">{resumeFiles.length}</span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <FileArchive className="h-4 w-4" />
                  ZIP Archive Resumes
                </span>
                <span className="font-semibold text-slate-900 dark:text-white">{zipInspection.validEntries.length}</span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Total Candidates Queued</span>
                <span
                  data-testid="total-queued-resumes"
                  className="rounded-md bg-indigo-50 px-2 py-0.5 text-sm font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                >
                  {totalQueuedResumes}
                </span>
              </div>
            </div>

            {isProcessing && (
              <div className="mt-4">
                <ProgressBar label="Uploading & Queuing Batch" value={uploadProgress} />
              </div>
            )}

            {submitError && (
              <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="mt-5 space-y-2">
              <Button type="submit" variant="primary" size="lg" disabled={isProcessing} className="w-full">
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading & Processing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Start AI Screening
                  </>
                )}
              </Button>
              <p className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                SHA-256 deduplication & async Celery scoring
              </p>
            </div>
          </Card>
        </div>
      </form>
    </div>
  );
}
