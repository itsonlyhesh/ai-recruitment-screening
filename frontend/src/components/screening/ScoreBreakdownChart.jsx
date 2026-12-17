import ProgressBar from '../common/ProgressBar';

export default function ScoreBreakdownChart({ scores, weights }) {
  const dimensions = [
    {
      key: 'skills',
      label: 'Required Technical Skills',
      value: scores?.skills ?? 0,
      weight: weights?.required_skills ?? weights?.skills ?? 40,
    },
    {
      key: 'experience',
      label: 'Relevant Experience Depth',
      value: scores?.experience ?? 0,
      weight: weights?.relevant_experience ?? weights?.experience ?? 25,
    },
    {
      key: 'education',
      label: 'Education & Credentials',
      value: scores?.education ?? 0,
      weight: weights?.education ?? 10,
    },
    {
      key: 'preferredSkills',
      label: 'Preferred Skills',
      value: scores?.preferredSkills ?? scores?.skills ?? 0,
      weight: weights?.preferred_skills ?? 15,
    },
    {
      key: 'certifications',
      label: 'Certifications',
      value: scores?.certifications ?? 0,
      weight: weights?.certifications ?? 10,
    },
  ];

  return (
    <div className="space-y-4">
      {dimensions.map((dim) => (
        <div key={dim.key}>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {dim.label}{' '}
              <span className="text-slate-400">({dim.weight}% weight)</span>
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {dim.value}%
            </span>
          </div>
          <ProgressBar value={dim.value} showPercent={false} heightClass="h-2.5" />
        </div>
      ))}

      {(scores?.semantic !== undefined || scores?.tfidf !== undefined) && (
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Semantic Similarity</span>
            <p className="font-bold text-indigo-600 dark:text-indigo-400">
              {scores?.semantic ?? 0}%
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">TF-IDF Similarity</span>
            <p className="font-bold text-slate-900 dark:text-slate-100">
              {scores?.tfidf ?? 0}%
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
