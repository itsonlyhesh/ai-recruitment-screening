/**
 * Phase 1 client-side screening simulation helpers.
 * Replaced/augmented by Django REST + Celery endpoints in Phases 2–6.
 */

const CANDIDATE_FIRST_NAMES = [
  'Jordan', 'Nadia', 'Rohan', 'Camila', 'Owen', 'Tessa', 'Kiran', 'Lucas', 'Meera', 'Julian',
];
const CANDIDATE_LAST_NAMES = [
  'Chen', 'Patel', 'Rivera', 'Kowalski', 'Sharma', 'Bennett', 'Okafor', 'Nguyen', 'Fischer', 'Sato',
];
const UNIVERSITIES = [
  'M.S. Computer Science, Georgia Tech',
  'B.S. Software Engineering, Univ. of Michigan',
  'M.S. Data Engineering, Carnegie Mellon',
  'B.S. Computer Science, UC Irvine',
  'B.Tech Information Technology, IIIT Hyderabad',
];
const COMPANIES = ['CloudScale', 'VertexLabs', 'PulseTech', 'CoreStack', 'BeaconAI', 'NorthStar Systems'];

function hashString(input) {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function cleanNameFromFilename(fileName, index) {
  const base = fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/(resume|cv|final|updated|2025|2026|\d+)/gi, ' ')
    .replace(/[_-]+/g, ' ')
    .trim();

  const words = base.split(/\s+/).filter((w) => w.length > 1);
  if (words.length >= 2) {
    return words
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  const first = CANDIDATE_FIRST_NAMES[index % CANDIDATE_FIRST_NAMES.length];
  const last = CANDIDATE_LAST_NAMES[(index * 3 + 1) % CANDIDATE_LAST_NAMES.length];
  return `${first} ${last}`;
}

export function getScoreTier(score) {
  if (score >= 85) return 'Strong Match';
  if (score >= 70) return 'Good Fit';
  if (score >= 55) return 'Partial Match';
  return 'Low Match';
}

export function buildScreeningFromSubmission({
  title,
  department,
  location,
  employmentType,
  experienceLevel,
  jdFileName,
  jdText,
  requiredSkills,
  weights,
  individualFiles,
  zipExtractedFiles,
}) {
  const allResumeEntries = [
    ...individualFiles.map((f) => ({ name: f.name, sourceType: 'individual' })),
    ...zipExtractedFiles.map((f) => ({ name: f.name, sourceType: 'zip' })),
  ];

  const normalizedSkills =
    requiredSkills.length > 0
      ? requiredSkills
      : ['Python', 'React', 'PostgreSQL', 'Docker', 'AWS'];

  const totalWeight =
    (weights.skills || 40) +
    (weights.experience || 25) +
    (weights.education || 15) +
    (weights.semantic || 20);

  const candidates = allResumeEntries.map((entry, idx) => {
    const seed = hashString(`${entry.name}-${title}-${idx}`);
    const name = cleanNameFromFilename(entry.name, idx + seed);
    const emailSlug = name.toLowerCase().replace(/\s+/g, '.');

    const skillScore = 52 + (seed % 46); // 52..97
    const expScore = 50 + ((seed >> 2) % 47);
    const eduScore = 64 + ((seed >> 4) % 34);
    const semanticScore = 54 + ((seed >> 3) % 44);

    const overallScore = Math.round(
      (skillScore * weights.skills +
        expScore * weights.experience +
        eduScore * weights.education +
        semanticScore * weights.semantic) /
        totalWeight
    );

    const matchCount = Math.max(
      1,
      Math.min(
        normalizedSkills.length,
        Math.round((skillScore / 100) * normalizedSkills.length)
      )
    );

    const matchedSkills = normalizedSkills.slice(0, matchCount);
    const missingSkills = normalizedSkills.slice(matchCount);
    const yearsExperience = 2 + (seed % 8);

    const status =
      overallScore >= 85
        ? 'Shortlisted'
        : overallScore >= 65
        ? 'Under Review'
        : 'On Hold';

    return {
      id: `cand-${Date.now()}-${idx + 1}`,
      name,
      email: `${emailSlug}@candidate-mail.com`,
      phone: `+1 (415) ${300 + (seed % 600)}-${1000 + (seed % 8999)}`,
      location: location || 'Remote',
      currentTitle: `${yearsExperience >= 5 ? 'Senior ' : ''}${title.split('(')[0].trim()}`,
      currentCompany: COMPANIES[seed % COMPANIES.length],
      yearsExperience,
      education: UNIVERSITIES[seed % UNIVERSITIES.length],
      noticePeriod: seed % 2 === 0 ? '2 weeks' : '3 weeks',
      expectedSalary: `$${135 + (seed % 65)},000`,
      resumeFileName: entry.name,
      sourceType: entry.sourceType,
      overallScore,
      status,
      scores: {
        skills: skillScore,
        experience: expScore,
        education: eduScore,
        semantic: semanticScore,
      },
      matchedSkills,
      missingSkills,
      bonusSkills: ['CI/CD', 'Agile', 'Unit Testing'].slice(0, 1 + (seed % 3)),
      aiSummary: `Automated Phase 1 preview evaluation for ${name}. Matched ${matchedSkills.length} of ${normalizedSkills.length} target competencies with ${yearsExperience} years of relevant industry delivery.`,
      strengths: [
        `Demonstrated alignment on ${matchedSkills.slice(0, 3).join(', ')}`,
        `${yearsExperience} years of progressive technical ownership`,
      ],
      gaps:
        missingSkills.length > 0
          ? [`Missing explicit evidence of ${missingSkills.join(', ')}`]
          : ['No critical skill gaps detected against JD criteria'],
      experienceTimeline: [
        {
          role: `${yearsExperience >= 5 ? 'Senior ' : ''}Engineer`,
          company: COMPANIES[seed % COMPANIES.length],
          period: '2022 – Present',
          summary: `Delivered scalable production systems utilizing ${matchedSkills.slice(0, 3).join(', ')}.`,
        },
      ],
      notes: '',
    };
  });

  candidates.sort((a, b) => b.overallScore - a.overallScore);

  return {
    id: `scr-${Date.now().toString().slice(-5)}`,
    title,
    department: department || 'Engineering',
    location: location || 'Remote',
    employmentType: employmentType || 'Full-time',
    experienceLevel: experienceLevel || '3–5 years',
    status: 'Completed',
    createdAt: new Date().toISOString(),
    jdFileName: jdFileName || 'Pasted_Job_Description.txt',
    jdSummary:
      jdText?.trim().slice(0, 220) ||
      `Screening campaign for ${title} evaluating candidates across weighted skill, experience, education, and semantic fit criteria.`,
    requiredSkills: normalizedSkills,
    weights,
    totalResumes: candidates.length,
    sourceBreakdown: {
      individual: individualFiles.length,
      zipArchive: zipExtractedFiles.length,
    },
    candidates,
  };
}
