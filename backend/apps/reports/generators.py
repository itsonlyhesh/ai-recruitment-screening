import csv
import io
from collections import Counter
import openpyxl
from openpyxl.styles import Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def build_screening_summary_payload(session) -> dict:
    results = list(
        session.results.select_related('candidate', 'candidate__resume')
        .order_by('-overall_score', 'rank')
    )
    total = len(results)
    shortlisted = [r for r in results if r.shortlist_status == 'shortlisted']
    avg_score = round(sum(r.overall_score for r in results) / total, 1) if total else 0.0
    top_score = round(results[0].overall_score, 1) if results else 0.0

    missing_counter = Counter()
    for r in results:
        for sk in r.missing_skills or []:
            missing_counter[sk] += 1

    return {
        'session_id': str(session.id),
        'title': session.title,
        'job_title': session.job.title,
        'department': session.job.department,
        'total_candidates': total,
        'shortlisted_count': len(shortlisted),
        'average_score': avg_score,
        'top_score': top_score,
        'skill_gaps': [
            {'skill': sk, 'missing_count': cnt}
            for sk, cnt in missing_counter.most_common(12)
        ],
        'results': results,
    }


def generate_csv_bytes(session) -> bytes:
    payload = build_screening_summary_payload(session)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        'Rank',
        'Candidate Name',
        'Email',
        'Designation',
        'Experience (Yrs)',
        'Overall Score',
        'Required Skills Score',
        'Experience Score',
        'Education Score',
        'Preferred Skills Score',
        'Certification Score',
        'Shortlist Status',
        'Matched Skills',
        'Missing Skills',
    ])
    for r in payload['results']:
        writer.writerow([
            r.rank,
            r.candidate.full_name,
            r.candidate.email,
            r.candidate.current_designation,
            r.candidate.total_experience_years if r.candidate.total_experience_years is not None else 'Unknown',
            r.overall_score,
            r.required_skills_score,
            r.experience_score,
            r.education_score,
            r.preferred_skills_score,
            r.certification_score,
            r.shortlist_status,
            '; '.join(r.matched_skills or []),
            '; '.join(r.missing_skills or []),
        ])
    return buf.getvalue().encode('utf-8')


def generate_excel_bytes(session) -> bytes:
    payload = build_screening_summary_payload(session)
    wb = openpyxl.Workbook()

    # Sheet 1: Candidate Ranking
    ws_rank = wb.active
    ws_rank.title = 'Candidate Ranking'
    headers = [
        'Rank', 'Candidate Name', 'Email', 'Designation', 'Exp (Yrs)',
        'Overall Score', 'Tech Skills', 'Experience', 'Education',
        'Preferred Skills', 'Certifications', 'Status', 'Matched Skills', 'Missing Skills',
    ]
    ws_rank.append(headers)
    header_fill = PatternFill(start_color='4F46E5', end_color='4F46E5', fill_type='solid')
    header_font = Font(color='FFFFFF', bold=True)
    for col_idx in range(1, len(headers) + 1):
        cell = ws_rank.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font

    for r in payload['results']:
        ws_rank.append([
            r.rank,
            r.candidate.full_name,
            r.candidate.email,
            r.candidate.current_designation,
            r.candidate.total_experience_years if r.candidate.total_experience_years is not None else 'Unknown',
            r.overall_score,
            r.required_skills_score,
            r.experience_score,
            r.education_score,
            r.preferred_skills_score,
            r.certification_score,
            r.shortlist_status,
            ', '.join(r.matched_skills or []),
            ', '.join(r.missing_skills or []),
        ])

    # Sheet 2: Screening Summary & Shortlist
    ws_sum = wb.create_sheet('Screening Summary')
    ws_sum.append(['Metric', 'Value'])
    ws_sum.append(['Screening Title', payload['title']])
    ws_sum.append(['Job Role', payload['job_title']])
    ws_sum.append(['Department', payload['department']])
    ws_sum.append(['Total Candidates', payload['total_candidates']])
    ws_sum.append(['Shortlisted Candidates', payload['shortlisted_count']])
    ws_sum.append(['Average Match Score', f"{payload['average_score']}%"])
    ws_sum.append(['Top Candidate Score', f"{payload['top_score']}%"])

    # Sheet 3: Skill Gap Analysis
    ws_gaps = wb.create_sheet('Skill Gap Analysis')
    ws_gaps.append(['Required Skill', 'Missing Candidate Count'])
    for item in payload['skill_gaps']:
        ws_gaps.append([item['skill'], item['missing_count']])

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def generate_pdf_bytes(session) -> bytes:
    payload = build_screening_summary_payload(session)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph(f"RecruitAI Screening Report: {payload['title']}", styles['Title']))
    elements.append(Spacer(1, 8))
    elements.append(
        Paragraph(
            f"Role: {payload['job_title']} | Department: {payload['department']} | "
            f"Candidates: {payload['total_candidates']} | Shortlisted: {payload['shortlisted_count']} | "
            f"Avg Score: {payload['average_score']}%",
            styles['Normal'],
        )
    )
    elements.append(Spacer(1, 14))

    table_data = [['Rank', 'Candidate', 'Designation', 'Overall', 'Skills', 'Status']]
    for r in payload['results'][:50]:
        table_data.append([
            str(r.rank),
            r.candidate.full_name[:26],
            r.candidate.current_designation[:24],
            f"{r.overall_score}%",
            f"{r.required_skills_score}%",
            r.shortlist_status,
        ])

    table = Table(table_data, repeatRows=1)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4f46e5')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#cbd5e1')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
        ('PADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(table)

    if payload['skill_gaps']:
        elements.append(Spacer(1, 16))
        elements.append(Paragraph('Top Missing Required Skills', styles['Heading2']))
        gap_data = [['Skill', 'Candidates Missing']] + [
            [g['skill'], str(g['missing_count'])] for g in payload['skill_gaps']
        ]
        gap_table = Table(gap_data, repeatRows=1)
        gap_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0f172a')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
            ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#cbd5e1')),
            ('PADDING', (0, 0), (-1, -1), 5),
        ]))
        elements.append(gap_table)

    doc.build(elements)
    return buf.getvalue()


def generate_candidate_pdf_bytes(result) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    cand = result.candidate
    elements = [
        Paragraph(f'Candidate Evaluation Report: {cand.full_name}', styles['Title']),
        Spacer(1, 8),
        Paragraph(
            f'Role: {result.screening_session.title} | Email: {cand.email} | '
            f'Designation: {cand.current_designation} | Status: {result.shortlist_status}',
            styles['Normal'],
        ),
        Spacer(1, 12),
        Paragraph(f'Overall Match Score: {result.overall_score}% (Rank #{result.rank})', styles['Heading2']),
        Paragraph(
            f'Required Skills: {result.required_skills_score}% | Experience: {result.experience_score}% | '
            f'Education: {result.education_score}% | Preferred Skills: {result.preferred_skills_score}% | '
            f'Certifications: {result.certification_score}%',
            styles['Normal'],
        ),
        Spacer(1, 10),
        Paragraph('AI/NLP Evaluation Explanation', styles['Heading3']),
        Paragraph(result.explanation or 'N/A', styles['Normal']),
        Spacer(1, 8),
        Paragraph(f"Matched Skills: {', '.join(result.matched_skills or ['None'])}", styles['Normal']),
        Paragraph(f"Missing Skills: {', '.join(result.missing_skills or ['None'])}", styles['Normal']),
    ]
    doc.build(elements)
    return buf.getvalue()
