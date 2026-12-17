import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JSZip from 'jszip';
import App from '../App';

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="chart-container">{children}</div>,
  BarChart: ({ children }) => <div>{children}</div>,
  Bar: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  Cell: () => <div />,
}));

function renderAt(path = '/login') {
  cleanup();
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('RecruitAI End-to-End Frontend', () => {
  it('redirects unauthenticated users to login and opens safe synthetic demo mode', async () => {
    const user = userEvent.setup();
    renderAt('/dashboard');

    expect(
      screen.getByRole('heading', { name: /sign in to your workspace/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /demo ui/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /welcome back/i })
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Screening Sessions')).toBeInTheDocument();
  });

  it('validates registration form fields and forgot password route', async () => {
    const user = userEvent.setup();
    renderAt('/login');

    await user.click(screen.getByRole('link', { name: /forgot password/i }));
    expect(
      screen.getByRole('heading', { name: /reset your password/i })
    ).toBeInTheDocument();

    renderAt('/register');
    await user.type(screen.getByLabelText(/full name/i), 'Jordan Taylor');
    await user.type(screen.getByLabelText(/organization/i), 'TalentScale AI');
    await user.type(screen.getByLabelText(/work email/i), 'jordan@talentscale.io');
    await user.type(screen.getByLabelText(/^password/i), 'SecurePass123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Mismatch123');
    await user.click(screen.getByRole('button', { name: /create recruiter account/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/passwords do not match/i);
  });

  it('validates JD, multi-resume, and real ZIP archive uploads in Create Screening', async () => {
    const user = userEvent.setup();
    localStorage.setItem('recruitai_demo_mode', 'true');
    localStorage.setItem(
      'recruitai_auth_user',
      JSON.stringify({
        id: 'usr-01',
        fullName: 'Elena Vance',
        email: 'elena.vance@acmecorp.io',
        role: 'Lead Technical Recruiter',
        organization: 'Acme Demo Talent (Synthetic)',
        avatarInitials: 'EV',
      })
    );

    renderAt('/screenings/new');

    await user.type(screen.getByLabelText(/job title/i), 'Principal Platform Engineer');

    const resumeInput = document.getElementById('multi-resume-upload');
    const r1 = new File(['Resume 1'], 'Alex_Morgan_Resume.pdf', { type: 'application/pdf' });
    const r2 = new File(['Resume 2'], 'Priya_Das_CV.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    await user.upload(resumeInput, [r1, r2]);

    const zip = new JSZip();
    zip.file('Sonia_Patel_Resume.pdf', 'pdf bytes');
    zip.file('ignore_me.exe', 'bad bytes');
    const zipBuffer = await zip.generateAsync({ type: 'uint8array' });
    const zipFile = new File([zipBuffer], 'bulk_resumes.zip', { type: 'application/zip' });

    const zipInput = document.getElementById('zip-resume-upload');
    await user.upload(zipInput, zipFile);

    await waitFor(() => {
      expect(screen.getByText(/verified 1 resumes in zip/i)).toBeInTheDocument();
    });
    expect(screen.getByTestId('total-queued-resumes')).toHaveTextContent('3');
  });

  it('navigates candidate profile, comparison matrix, reports, and settings', async () => {
    const user = userEvent.setup();
    localStorage.setItem('recruitai_demo_mode', 'true');
    localStorage.setItem(
      'recruitai_auth_user',
      JSON.stringify({
        id: 'usr-01',
        fullName: 'Elena Vance',
        email: 'elena.vance@acmecorp.io',
        role: 'Lead Technical Recruiter',
        organization: 'Acme Demo Talent (Synthetic)',
        avatarInitials: 'EV',
      })
    );

    renderAt('/screenings/scr-101/candidates/cand-101');
    expect(
      await screen.findByRole('heading', { name: /aarav mehta/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/weighted score breakdown/i)).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /candidate compare/i }));
    expect(
      screen.getByRole('heading', { name: /candidate comparison matrix/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /reports & analytics/i }));
    expect(
      screen.getByRole('heading', { name: /screening reports & analytics/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /settings/i }));
    expect(
      screen.getByRole('heading', { name: /workspace & ai configuration/i })
    ).toBeInTheDocument();
  });
});
