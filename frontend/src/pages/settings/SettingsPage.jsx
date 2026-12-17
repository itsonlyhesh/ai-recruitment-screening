import { useEffect, useState } from 'react';
import { Save, Shield, Cpu, Trash2, Sun, Moon, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import apiClient, { extractApiError } from '../../services/apiClient';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';

export default function SettingsPage() {
  const { user, isDemoMode, updateProfile } = useAuth();
  const { theme, setTheme } = useTheme();

  const [profile, setProfile] = useState({
    fullName: user?.fullName || '',
    jobTitle: user?.jobTitle || '',
  });
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
  });
  const [orgSettings, setOrgSettings] = useState({
    name: user?.organization || '',
    industry: 'Enterprise Software',
    ai_provider: 'openai',
    ai_model: 'gpt-4o-mini',
    enable_llm_analysis: true,
    data_retention_days: 90,
    auto_delete_expired: false,
    ai_provider_configured: false,
    storage_backend: 'local',
    scoring_weights: {
      required_skills: 40,
      relevant_experience: 25,
      education: 10,
      preferred_skills: 15,
      certifications: 10,
    },
  });

  useEffect(() => {
    if (isDemoMode) return;
    apiClient
      .get('/organizations/current/')
      .then((res) => setOrgSettings((prev) => ({ ...prev, ...res.data })))
      .catch(() => {});
  }, [isDemoMode]);

  const totalWeight = Object.values(orgSettings.scoring_weights || {}).reduce(
    (sum, v) => sum + Number(v || 0),
    0
  );

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await updateProfile(profile);
      toast.success('Recruiter profile updated');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update profile'));
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (isDemoMode) {
      toast.error('Password changes are disabled in Demo Mode');
      return;
    }
    try {
      await apiClient.post('/auth/change-password/', {
        current_password: passwords.currentPassword,
        new_password: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '' });
      toast.success('Password updated successfully');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to change password'));
    }
  };

  const handleSaveOrgSettings = async (e) => {
    e.preventDefault();
    if (totalWeight !== 100) {
      toast.error(`Scoring weights must sum to 100% (currently ${totalWeight}%)`);
      return;
    }
    if (isDemoMode) {
      toast.success('Preview settings saved locally in Demo Mode');
      return;
    }
    try {
      const res = await apiClient.patch('/organizations/current/', {
        name: orgSettings.name,
        industry: orgSettings.industry,
        ai_provider: orgSettings.ai_provider,
        ai_model: orgSettings.ai_model,
        enable_llm_analysis: orgSettings.enable_llm_analysis,
        data_retention_days: Number(orgSettings.data_retention_days),
        auto_delete_expired: orgSettings.auto_delete_expired,
        scoring_weights: orgSettings.scoring_weights,
      });
      setOrgSettings((prev) => ({ ...prev, ...res.data }));
      toast.success('Organization, AI & scoring settings saved');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save organization settings'));
    }
  };

  const handleRetentionPurge = async () => {
    if (isDemoMode) {
      toast.error('Retention purge requires a live backend session');
      return;
    }
    try {
      const res = await apiClient.post('/organizations/retention-purge/', {
        retention_days: Number(orgSettings.data_retention_days),
      });
      toast.success(`Purged ${res.data.purged_resumes} expired resume file(s)`);
    } catch (err) {
      toast.error(extractApiError(err, 'Retention purge failed'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Workspace & AI Configuration
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage recruiter profile, organization details, scoring rubric weights, AI settings, and data retention.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              theme === 'light'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              theme === 'dark'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Recruiter Profile">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                type="text"
                value={profile.fullName}
                onChange={(e) => setProfile((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Role / Job Title
              </label>
              <input
                type="text"
                value={profile.jobTitle}
                onChange={(e) => setProfile((p) => ({ ...p, jobTitle: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <Button type="submit" variant="primary" size="sm">
              <Save className="h-4 w-4" />
              Save Profile
            </Button>
          </form>
        </Card>

        <Card title="Security & Password">
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Current Password
              </label>
              <input
                type="password"
                required
                value={passwords.currentPassword}
                onChange={(e) =>
                  setPasswords((p) => ({ ...p, currentPassword: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={passwords.newPassword}
                onChange={(e) =>
                  setPasswords((p) => ({ ...p, newPassword: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              <Lock className="h-4 w-4" />
              Update Password
            </Button>
          </form>
        </Card>
      </div>

      <form onSubmit={handleSaveOrgSettings} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          title="Organization & AI Engine Settings"
          action={
            <Badge variant={orgSettings.ai_provider_configured ? 'success' : 'warning'}>
              <Cpu className="h-3 w-3" />
              {orgSettings.ai_provider_configured ? 'API Key Configured' : 'Deterministic NLP Fallback'}
            </Badge>
          }
        >
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Organization Name
              </label>
              <input
                type="text"
                value={orgSettings.name}
                onChange={(e) => setOrgSettings((o) => ({ ...o, name: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  AI Provider
                </label>
                <select
                  value={orgSettings.ai_provider}
                  onChange={(e) => setOrgSettings((o) => ({ ...o, ai_provider: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="openai">OpenAI Compatible</option>
                  <option value="local_nlp">Local NLP / SBERT Only</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  AI Model
                </label>
                <input
                  type="text"
                  value={orgSettings.ai_model}
                  onChange={(e) => setOrgSettings((o) => ({ ...o, ai_model: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={orgSettings.enable_llm_analysis}
                onChange={(e) =>
                  setOrgSettings((o) => ({ ...o, enable_llm_analysis: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Enable LLM qualitative explanation (when OPENAI_API_KEY is configured on server)
            </label>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Shield className="h-3.5 w-3.5 text-indigo-500" />
                    Data Retention Policy (Days)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Private storage backend: {orgSettings.storage_backend}
                  </p>
                </div>
                <input
                  type="number"
                  min={7}
                  max={3650}
                  value={orgSettings.data_retention_days}
                  onChange={(e) =>
                    setOrgSettings((o) => ({ ...o, data_retention_days: e.target.value }))
                  }
                  className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="mt-3 flex justify-end">
                <Button type="button" variant="danger" size="sm" onClick={handleRetentionPurge}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Purge Expired Resumes
                </Button>
              </div>
            </div>
          </div>
        </Card>

        <Card
          title="Default Scoring Configuration"
          subtitle="Weights apply to new screening sessions (must total 100%)"
        >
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
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {item.label}
                  </span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {orgSettings.scoring_weights[item.key]}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="70"
                  step="5"
                  value={orgSettings.scoring_weights[item.key]}
                  onChange={(e) =>
                    setOrgSettings((o) => ({
                      ...o,
                      scoring_weights: {
                        ...o.scoring_weights,
                        [item.key]: Number(e.target.value),
                      },
                    }))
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
              <span>Total Rubric Weight</span>
              <span>{totalWeight}%</span>
            </div>

            <Button type="submit" variant="primary" className="w-full">
              <Save className="h-4 w-4" />
              Save Workspace & Scoring Settings
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
}
