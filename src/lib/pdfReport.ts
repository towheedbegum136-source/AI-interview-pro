import { jsPDF } from 'jspdf';
import { SCORE_DISCLAIMER, type PerformanceReport, type InterviewTurn } from '../types';
import { formatFirestoreTimestamp } from './firebase';

export function downloadPerformanceReportPdf(
  report: PerformanceReport,
  candidateName: string,
  turns: InterviewTurn[] = [],
  brandName = 'AI Interview Pro',
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 52;
    }
  };

  const addSectionTitle = (title: string) => {
    ensureSpace(34);
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, y);
    y += 6;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  const addWrappedText = (text: string, fontSize = 10, color: [number, number, number] = [51, 65, 85]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(15);
      doc.text(line, margin, y);
      y += 14;
    }
  };

  const addBulletList = (items: string[]) => {
    if (!items.length) {
      addWrappedText('None recorded for this session.');
      return;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    for (const item of items) {
      const lines = doc.splitTextToSize(`•  ${item}`, maxWidth - 8) as string[];
      for (const line of lines) {
        ensureSpace(15);
        doc.text(line, margin + 4, y);
        y += 14;
      }
      y += 2;
    }
  };

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 108, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text(brandName.toUpperCase(), margin, 36);

  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('Interview Performance Report', margin, 64);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `${report.jobTitle}  ·  ${report.industry}  ·  ${formatFirestoreTimestamp(report.createdAt)}`,
    margin,
    86,
  );

  // Score highlight box
  y = 132;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, maxWidth, 72, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(29, 78, 216);
  doc.text(`${report.overallScore}/100`, margin + 20, y + 44);
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Overall Interview Score', margin + 150, y + 29);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Candidate: ${candidateName}   |   Type: ${report.interviewType || 'Mock'}   |   Level: ${report.experienceLevel || '—'}`,
    margin + 150,
    y + 49,
  );
  y += 96;

  // Competency scores
  addSectionTitle('Competency Breakdown');
  const metrics: Array<readonly [string, number]> = [
    ['Technical Knowledge', report.technicalKnowledge ?? 0],
    ['Communication', report.communication ?? 0],
    ...(typeof report.confidenceRating === 'number'
      ? ([['Confidence (est.)*', report.confidenceRating]] as const)
      : []),
    ['Problem Solving', report.problemSolving ?? 0],
    ['Answer Quality', report.answerQuality ?? 0],
    ['Role Suitability', report.roleSuitability ?? 0],
  ];

  for (const [label, value] of metrics) {
    ensureSpace(24);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text(label, margin, y);
    const barX = margin + 145;
    const barWidth = maxWidth - 205;
    doc.setFillColor(226, 232, 240);
    doc.rect(barX, y - 8, barWidth, 8, 'F');
    doc.setFillColor(29, 78, 216);
    doc.rect(barX, y - 8, (barWidth * Math.max(0, Math.min(100, value))) / 100, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.text(`${value}%`, pageWidth - margin, y, { align: 'right' });
    y += 22;
  }

  addSectionTitle('Executive Summary');
  addWrappedText(report.summary || 'No summary provided.');

  addSectionTitle('Key Strengths');
  addBulletList(report.strengths || []);

  addSectionTitle('Areas for Improvement');
  addBulletList(report.weaknesses || []);

  addSectionTitle('Questions Requiring Improvement');
  addBulletList(report.questionsToImprove || []);

  addSectionTitle('Personalized Recommendations');
  addBulletList(report.recommendations || []);

  if (report.grammarFeedback || report.languageNotes) {
    addSectionTitle('Grammar & Language Feedback');
    if (report.grammarFeedback) addWrappedText(report.grammarFeedback);
    if (report.languageNotes) {
      y += 4;
      addWrappedText(`Language notes: ${report.languageNotes}`);
    }
  }

  if (report.suggestedPracticeQuestions && report.suggestedPracticeQuestions.length > 0) {
    addSectionTitle('Suggested Practice Questions');
    addBulletList(report.suggestedPracticeQuestions);
  }

  addSectionTitle('Evaluation Notice');
  addWrappedText(report.scoreDisclaimer || SCORE_DISCLAIMER, 9, [71, 85, 105]);

  if (turns.length > 0) {
    addSectionTitle('Session Transcript & Feedback');
    for (const turn of turns) {
      ensureSpace(64);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      const qHeader = `Q${turn.turnNumber}: ${turn.questionCategory || 'Question'}  (${turn.scoreOverall ?? '—'}/10)`;
      doc.text(qHeader, margin, y);
      y += 14;
      addWrappedText(turn.question, 9.5, [30, 41, 59]);
      y += 2;
      addWrappedText(`Candidate Answer: ${turn.answer || 'No response recorded.'}`, 9, [71, 85, 105]);
      if (turn.feedback) {
        addWrappedText(`Feedback: ${turn.feedback}`, 9, [29, 78, 216]);
      }
      y += 10;
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated by ${brandName} · Written evaluation only (no vocal confidence inferred from text). Page ${i} of ${totalPages}`,
      margin,
      pageHeight - 24,
    );
  }

  const safeSlug = (report.jobTitle || 'interview').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  doc.save(`ai-interview-pro-report-${safeSlug}.pdf`);
}

export function downloadResultsSummaryPdf(
  reports: PerformanceReport[],
  averages: {
    overall: number | null;
    communication: number | null;
    technical: number | null;
    problemSolving: number | null;
    confidence: number | null;
    answerQuality: number | null;
  } | null,
  candidateName: string,
  brandName = 'AI Interview Pro',
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 52;
    }
  };

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 102, 'F');
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 98, pageWidth, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(191, 219, 254);
  doc.text(brandName.toUpperCase(), margin, 36);
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('Interview Results Summary', margin, 64);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Candidate: ${candidateName}  ·  ${reports.length} Completed Session${reports.length === 1 ? '' : 's'}`, margin, 84);

  y = 132;
  if (averages) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Average Scores Overview', margin, y);
    y += 12;

    const cards: Array<[string, number | null]> = [
      ['Overall', averages.overall],
      ['Communication', averages.communication],
      ['Technical', averages.technical],
      ['Problem Solving', averages.problemSolving],
      ['Answer Quality', averages.answerQuality],
      ['Confidence (est.)*', averages.confidence],
    ];

    const colW = (maxWidth - 20) / 3;
    cards.forEach(([label, val], idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = margin + col * (colW + 10);
      const boxY = y + row * 56;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, boxY, colW, 46, 5, 5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(label, x + 12, boxY + 17);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(29, 78, 216);
      doc.text(val !== null ? `${val}/100` : '—', x + 12, boxY + 35);
    });
    y += 128;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Completed Interview Sessions', margin, y);
  y += 8;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  for (const r of reports) {
    ensureSpace(58);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${r.jobTitle} (${r.interviewType || 'Mock'})`, margin, y);
    doc.setTextColor(29, 78, 216);
    doc.text(`${r.overallScore}/100`, pageWidth - margin, y, { align: 'right' });
    y += 13;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${r.industry} · ${formatFirestoreTimestamp(r.createdAt)} · Comm: ${r.communication ?? '—'} · Tech: ${r.technicalKnowledge ?? '—'} · Conf*: ${r.confidenceRating ?? '—'}`, margin, y);
    y += 13;

    if (r.summary) {
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      const lines = doc.splitTextToSize(r.summary, maxWidth) as string[];
      for (const line of lines.slice(0, 3)) {
        ensureSpace(13);
        doc.text(line, margin, y);
        y += 12.5;
      }
    }
    y += 8;
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y - 4, pageWidth - margin, y - 4);
  }

  ensureSpace(40);
  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const discLines = doc.splitTextToSize(SCORE_DISCLAIMER, maxWidth) as string[];
  for (const line of discLines) {
    ensureSpace(12);
    doc.text(line, margin, y);
    y += 11;
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Generated by ${brandName} · Page ${i} of ${totalPages}`, margin, pageHeight - 24);
  }

  doc.save('ai-interview-pro-results-summary.pdf');
}

export function downloadImprovedCvPdf(
  cvText: string,
  originalFileName: string,
  targetRole?: string,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  if (targetRole?.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(29, 78, 216);
    doc.text(`TAILORED FOR: ${targetRole.trim().toUpperCase()}`, margin, y);
    y += 18;
  }

  const rawLines = (cvText || '').split(/\r?\n/);
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y += 6;
      continue;
    }
    const isHeading =
      trimmed.length <= 48 &&
      trimmed === trimmed.toUpperCase() &&
      /[A-Z]{2,}/.test(trimmed);

    if (isHeading) {
      ensureSpace(28);
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(trimmed, margin, y);
      y += 4;
      doc.setDrawColor(29, 78, 216);
      doc.setLineWidth(0.8);
      doc.line(margin, y, pageWidth - margin, y);
      y += 13;
      continue;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(trimmed, maxWidth) as string[];
    for (const wLine of wrapped) {
      ensureSpace(14);
      doc.text(wLine, margin, y);
      y += 13.5;
    }
  }

  const slug = originalFileName
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 44);
  doc.save(`${slug || 'cv'}-improved-ats.pdf`);
}
