import { jsPDF } from 'jspdf';
import type { CvDraft } from '../types';

function splitBullets(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*\u2022]\s*/, '').trim())
    .filter(Boolean);
}

export function buildCvPlainText(draft: CvDraft): string {
  const lines: string[] = [];
  if (draft.fullName.trim()) lines.push(draft.fullName.trim().toUpperCase());
  if (draft.headline.trim()) lines.push(draft.headline.trim());

  const contacts = [draft.email, draft.phone, draft.location, draft.linkedin, draft.website]
    .map((v) => v.trim())
    .filter(Boolean);
  if (contacts.length > 0) lines.push(contacts.join(' | '));

  if (draft.summary.trim()) {
    lines.push('', 'PROFESSIONAL SUMMARY', draft.summary.trim());
  }

  const validExp = draft.experience.filter((e) => e.role.trim() || e.company.trim());
  if (validExp.length > 0) {
    lines.push('', 'EXPERIENCE');
    for (const exp of validExp) {
      const titleLine = [exp.role.trim(), exp.company.trim()].filter(Boolean).join(' — ');
      const dateRange = [exp.startDate.trim(), exp.current ? 'Present' : exp.endDate.trim()]
        .filter(Boolean)
        .join(' – ');
      const meta = [dateRange, exp.location.trim()].filter(Boolean).join(' | ');
      lines.push(titleLine + (meta ? ` (${meta})` : ''));
      for (const b of splitBullets(exp.bullets)) {
        lines.push(`- ${b}`);
      }
      lines.push('');
    }
  }

  const validEdu = draft.education.filter((e) => e.degree.trim() || e.institution.trim());
  if (validEdu.length > 0) {
    lines.push('EDUCATION');
    for (const edu of validEdu) {
      const head = [edu.degree.trim(), edu.institution.trim()].filter(Boolean).join(' — ');
      const meta = [edu.year.trim(), edu.location.trim()].filter(Boolean).join(' | ');
      lines.push(head + (meta ? ` (${meta})` : ''));
      if (edu.details.trim()) lines.push(edu.details.trim());
    }
    lines.push('');
  }

  if (draft.skills.length > 0) {
    lines.push('SKILLS', draft.skills.join(', '), '');
  }

  const validProjects = draft.projects.filter((p) => p.name.trim());
  if (validProjects.length > 0) {
    lines.push('PROJECTS');
    for (const proj of validProjects) {
      lines.push(proj.name.trim() + (proj.link.trim() ? ` (${proj.link.trim()})` : ''));
      if (proj.description.trim()) lines.push(proj.description.trim());
    }
    lines.push('');
  }

  const validCerts = draft.certifications.filter((c) => c.name.trim());
  if (validCerts.length > 0) {
    lines.push('CERTIFICATIONS');
    for (const cert of validCerts) {
      lines.push([cert.name.trim(), cert.issuer.trim(), cert.year.trim()].filter(Boolean).join(' — '));
    }
    lines.push('');
  }

  const validLangs = draft.languages.filter((l) => l.name.trim());
  if (validLangs.length > 0) {
    lines.push(
      'LANGUAGES',
      validLangs.map((l) => (l.level.trim() ? `${l.name.trim()} (${l.level.trim()})` : l.name.trim())).join(', '),
    );
  }

  return lines.join('\n').trim();
}

export function downloadCvPdf(draft: CvDraft): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const maxWidth = pageWidth - marginX * 2;
  const bottomMargin = 46;

  const isClassic = draft.template === 'classic';
  const isModern = draft.template === 'modern';
  const bodyFont = isClassic ? 'times' : 'helvetica';
  const accent: [number, number, number] = isModern ? [29, 78, 216] : [15, 23, 42];

  let y = 50;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - bottomMargin) {
      doc.addPage();
      y = 48;
    }
  };

  const contacts = [draft.email, draft.phone, draft.location, draft.linkedin, draft.website]
    .map((v) => v.trim())
    .filter(Boolean);

  // Header
  if (isModern) {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 108, 'F');
    doc.setFillColor(29, 78, 216);
    doc.rect(0, 104, pageWidth, 4, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(255, 255, 255);
    doc.text(draft.fullName.trim() || 'Your Name', marginX, 46);

    if (draft.headline.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11.5);
      doc.setTextColor(191, 219, 254);
      doc.text(draft.headline.trim(), marginX, 66);
    }

    if (contacts.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(203, 213, 225);
      const contactLines = doc.splitTextToSize(contacts.join('  •  '), maxWidth) as string[];
      doc.text(contactLines.slice(0, 2), marginX, 86);
    }
    y = 132;
  } else if (isClassic) {
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42);
    doc.text(draft.fullName.trim() || 'Your Name', pageWidth / 2, y, { align: 'center' });
    y += 18;

    if (draft.headline.trim()) {
      doc.setFont('times', 'italic');
      doc.setFontSize(11.5);
      doc.setTextColor(51, 65, 85);
      doc.text(draft.headline.trim(), pageWidth / 2, y, { align: 'center' });
      y += 15;
    }

    if (contacts.length > 0) {
      doc.setFont('times', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      const contactLines = doc.splitTextToSize(contacts.join('  |  '), maxWidth) as string[];
      for (const line of contactLines) {
        doc.text(line, pageWidth / 2, y, { align: 'center' });
        y += 12;
      }
    }
    y += 4;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1.1);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 18;
  } else {
    // minimal
    doc.setFillColor(15, 23, 42);
    doc.rect(marginX, 42, 3, 48, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(21);
    doc.setTextColor(15, 23, 42);
    doc.text(draft.fullName.trim() || 'Your Name', marginX + 14, 58);

    if (draft.headline.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(71, 85, 105);
      doc.text(draft.headline.trim(), marginX + 14, 76);
    }

    y = 104;
    if (contacts.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(100, 116, 139);
      const contactLines = doc.splitTextToSize(contacts.join('  ·  '), maxWidth) as string[];
      for (const line of contactLines) {
        doc.text(line, marginX, y);
        y += 12;
      }
    }
    y += 8;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.75);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 18;
  }

  const addSectionHeader = (title: string) => {
    ensureSpace(34);
    y += 6;
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(isClassic ? 11 : 10);
    doc.setTextColor(accent[0], accent[1], accent[2]);
    doc.text(title.toUpperCase(), marginX, y);
    y += 4;
    if (isModern) {
      doc.setDrawColor(29, 78, 216);
      doc.setLineWidth(1.2);
      doc.line(marginX, y, marginX + 42, y);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.6);
      doc.line(marginX + 42, y, pageWidth - marginX, y);
    } else if (isClassic) {
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.6);
      doc.line(marginX, y, pageWidth - marginX, y);
    } else {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.6);
      doc.line(marginX, y, pageWidth - marginX, y);
    }
    y += 14;
  };

  const addParagraph = (text: string, size = 10, color: [number, number, number] = [51, 65, 85]) => {
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(14);
      doc.text(line, marginX, y);
      y += 13.5;
    }
    y += 4;
  };

  if (draft.summary.trim()) {
    addSectionHeader('Professional Summary');
    addParagraph(draft.summary.trim(), 9.8, [51, 65, 85]);
  }

  const validExp = draft.experience.filter((e) => e.role.trim() || e.company.trim());
  if (validExp.length > 0) {
    addSectionHeader('Experience');
    for (const exp of validExp) {
      ensureSpace(36);
      const dateRange = [exp.startDate.trim(), exp.current ? 'Present' : exp.endDate.trim()]
        .filter(Boolean)
        .join(' – ');
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(10.2);
      doc.setTextColor(15, 23, 42);
      doc.text(exp.role.trim() || 'Role', marginX, y);
      if (dateRange) {
        doc.setFont(bodyFont, 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(100, 116, 139);
        doc.text(dateRange, pageWidth - marginX, y, { align: 'right' });
      }
      y += 13;

      const subLine = [exp.company.trim(), exp.location.trim()].filter(Boolean).join(' · ');
      if (subLine) {
        doc.setFont(bodyFont, isClassic ? 'italic' : 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(71, 85, 105);
        doc.text(subLine, marginX, y);
        y += 13;
      }

      const bullets = splitBullets(exp.bullets);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      for (const b of bullets) {
        const lines = doc.splitTextToSize(`•  ${b}`, maxWidth - 10) as string[];
        for (const line of lines) {
          ensureSpace(13);
          doc.text(line, marginX + 6, y);
          y += 13;
        }
      }
      y += 7;
    }
  }

  const validEdu = draft.education.filter((e) => e.degree.trim() || e.institution.trim());
  if (validEdu.length > 0) {
    addSectionHeader('Education');
    for (const edu of validEdu) {
      ensureSpace(30);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(edu.degree.trim() || 'Degree', marginX, y);
      if (edu.year.trim()) {
        doc.setFont(bodyFont, 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(100, 116, 139);
        doc.text(edu.year.trim(), pageWidth - marginX, y, { align: 'right' });
      }
      y += 13;
      const instLine = [edu.institution.trim(), edu.location.trim()].filter(Boolean).join(' · ');
      if (instLine) {
        doc.setFont(bodyFont, 'normal');
        doc.setFontSize(9.4);
        doc.setTextColor(71, 85, 105);
        doc.text(instLine, marginX, y);
        y += 12.5;
      }
      if (edu.details.trim()) {
        addParagraph(edu.details.trim(), 9.2, [71, 85, 105]);
      } else {
        y += 4;
      }
    }
  }

  if (draft.skills.length > 0) {
    addSectionHeader('Skills');
    addParagraph(draft.skills.join('  •  '), 9.5, [30, 41, 59]);
  }

  const validProjects = draft.projects.filter((p) => p.name.trim());
  if (validProjects.length > 0) {
    addSectionHeader('Projects');
    for (const proj of validProjects) {
      ensureSpace(26);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(9.8);
      doc.setTextColor(15, 23, 42);
      doc.text(proj.name.trim(), marginX, y);
      if (proj.link.trim()) {
        doc.setFont(bodyFont, 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(29, 78, 216);
        doc.text(proj.link.trim(), pageWidth - marginX, y, { align: 'right' });
      }
      y += 13;
      if (proj.description.trim()) {
        addParagraph(proj.description.trim(), 9.4, [51, 65, 85]);
      } else {
        y += 4;
      }
    }
  }

  const validCerts = draft.certifications.filter((c) => c.name.trim());
  if (validCerts.length > 0) {
    addSectionHeader('Certifications');
    for (const cert of validCerts) {
      ensureSpace(16);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const label = [cert.name.trim(), cert.issuer.trim()].filter(Boolean).join(' — ');
      doc.text(`•  ${label}`, marginX + 4, y);
      if (cert.year.trim()) {
        doc.setTextColor(100, 116, 139);
        doc.text(cert.year.trim(), pageWidth - marginX, y, { align: 'right' });
      }
      y += 14;
    }
    y += 4;
  }

  const validLangs = draft.languages.filter((l) => l.name.trim());
  if (validLangs.length > 0) {
    addSectionHeader('Languages');
    const langText = validLangs
      .map((l) => (l.level.trim() ? `${l.name.trim()} (${l.level.trim()})` : l.name.trim()))
      .join('  •  ');
    addParagraph(langText, 9.5, [51, 65, 85]);
  }

  const slug = (draft.fullName || draft.title || 'cv')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  doc.save(`${slug || 'cv'}-resume.pdf`);
}
