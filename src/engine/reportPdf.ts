/**
 * One-page (where possible) clinician summary as a real PDF, built in the browser.
 * Plain wording, no headings beyond what a primary care provider needs to scan.
 */
import { jsPDF } from 'jspdf';
import { HANDS, ASYM_FLAG, fmtBirthDate, fmtDate, symptomLines, testLegend, type ReportModel } from './reportData';
import { STATUS_WORD, drawPoseThumb } from './poseThumb';
import type { PoseDef, PoseResult } from './handPose';
import { REGIONS } from './regions';

export type SectionId = 'patient' | 'findings' | 'tests' | 'rom' | 'symptoms' | 'painMap' | 'questions';

export interface PdfInput {
  model: ReportModel;
  include: Record<SectionId, boolean>;
  patient: { name: string; dob: string };
  painNow: number;
}

const INK = '#1a1a1a';
const MUTED = '#6b6b6b';
const RULE = '#bdbdbd';
const PAIN = '#b8583c';

/** Reached-vs-goal drawing for one pose, as a PNG for the PDF. */
function thumbPng(pose: PoseDef, side: 'right' | 'left', result: PoseResult | undefined, neutralPitch: number) {
  const c = document.createElement('canvas');
  const k = 3;
  c.width = 60 * k;
  c.height = 80 * k;
  const g = c.getContext('2d')!;
  g.scale(k, k);
  drawPoseThumb(g, 60, 80, { pose, side, result, neutralPitch, colors: { line: '#2f6f5f', ghost: '#8c8c8c', pain: PAIN, fill: '#ffffff' } });
  return c.toDataURL('image/png');
}

/** Renders the pain map for one hand to a PNG data URL. */
async function painMapPng(counts: Record<string, number>, side: 'right' | 'left') {
  const max = Math.max(1, ...Object.values(counts));
  const paths = REGIONS.map(
    (r) =>
      `<path d="${r.d}" fill="#df866c" fill-opacity="${(((counts[r.id] ?? 0) / max) * 0.8).toFixed(2)}" stroke="#3f7567" stroke-width="2.5" stroke-linejoin="round"/>`
  ).join('');
  const body = side === 'left' ? `<g transform="translate(240 0) scale(-1 1)">${paths}</g>` : paths;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 20 160 300" width="320" height="600">${body}</svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 600;
  c.getContext('2d')!.drawImage(img, 0, 0);
  return c.toDataURL('image/png');
}

export async function buildSummaryPdf({ model, include, patient, painNow }: PdfInput) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 54;
  const CW = W - M * 2;
  let y = M;

  const ensure = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const font = (size: number, style: 'normal' | 'bold' = 'normal', color = INK) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(color);
  };
  const rule = (yy: number, color = RULE) => {
    doc.setDrawColor(color);
    doc.setLineWidth(0.6);
    doc.line(M, yy, W - M, yy);
  };
  const heading = (text: string) => {
    ensure(40);
    y += 14;
    font(11, 'bold');
    doc.text(text, M, y);
    y += 14;
  };
  /** Wrapped paragraph; returns nothing, advances y. */
  const para = (text: string, opts: { x?: number; width?: number; size?: number; color?: string; bullet?: boolean } = {}) => {
    const size = opts.size ?? 10;
    const x = opts.x ?? M;
    const indent = opts.bullet ? 10 : 0;
    font(size, 'normal', opts.color ?? INK);
    const lines = doc.splitTextToSize(text, (opts.width ?? CW) - indent) as string[];
    const lh = size * 1.32;
    ensure(lines.length * lh);
    if (opts.bullet) doc.text('•', x, y);
    doc.text(lines, x + indent, y);
    y += lines.length * lh;
  };
  /** Simple table: header row, thin rule, rows. */
  const table = (cols: { label: string; x: number }[], rows: string[][]) => {
    ensure(16 + rows.length * 14);
    font(8.5, 'bold', MUTED);
    cols.forEach((c) => doc.text(c.label, M + c.x, y));
    rule(y + 4);
    y += 16;
    font(10);
    for (const row of rows) {
      ensure(14);
      row.forEach((cell, i) => doc.text(cell, M + cols[i].x, y));
      y += 14;
    }
  };

  // Header
  font(15, 'bold');
  doc.text('Hand and wrist self-check', M, y + 4);
  font(10, 'normal', MUTED);
  doc.text(fmtDate(Date.now()), W - M, y + 4, { align: 'right' });
  y += 22;
  if (include.patient) {
    font(10);
    const name = patient.name.trim() || '____________________________';
    const dob = fmtBirthDate(patient.dob) || '______________';
    doc.text(`Name: ${name}`, M, y);
    doc.text(`Date of birth: ${dob}`, M + CW * 0.6, y);
    y += 14;
  }
  para('Patient self-tracked at home with Healthy Hands. Not a diagnosis.', { size: 8.5, color: MUTED });
  rule(y - 4, INK);
  y += 4;

  const m = model;

  if (include.findings) {
    heading('Key findings');
    if (m.findings.length) m.findings.forEach((f) => para(f, { bullet: true }));
    else para(`No side-to-side difference of ${ASYM_FLAG}% or more and no drop from baseline.`);
  }

  if (include.tests && m.has.tests) {
    heading('Hand function (0–100, latest set)');
    table(
      [
        { label: 'Test', x: 0 },
        { label: 'Right', x: 150 },
        { label: 'Left', x: 210 },
        { label: 'Difference', x: 270 },
      ],
      m.functionRows.map((t) => [
        t.name,
        t.rv != null ? String(t.rv) : '—',
        t.lv != null ? String(t.lv) : '—',
        t.asym != null ? (t.asym === 0 ? 'even' : `${t.asym}% lower ${t.lower}`) : '—',
      ])
    );
    para(testLegend(m.functionRows), { size: 8.5, color: MUTED });
  }

  if (include.rom && m.has.rom) {
    heading('Range of motion (webcam)');
    const gutter = 40;
    const cell = (CW - gutter) / m.poses.length;
    const iw = cell - 10;
    const ih = iw * (4 / 3);
    for (const h of m.romHands) {
      const session = m.rom[h]!;
      ensure(ih + 26);
      font(9, 'bold');
      doc.text(h === 'right' ? 'Right' : 'Left', M, y + ih / 2);
      font(7.5, 'normal', MUTED);
      doc.text(fmtDate(session.date).replace(/, \d{4}$/, ''), M, y + ih / 2 + 10);
      m.poses.forEach((p, i) => {
        const r = session.poses[i];
        const x = M + gutter + i * cell + (cell - iw) / 2;
        doc.addImage(thumbPng(p, h, r, session.neutralPitch), 'PNG', x, y - 4, iw, ih);
        const cx = x + iw / 2;
        font(6.5, 'normal', MUTED);
        doc.text(p.short, cx, y + ih + 4, { align: 'center' });
        font(7.5, 'bold', r?.status === 'painful' ? PAIN : INK);
        doc.text(r ? STATUS_WORD[r.status] : '-', cx, y + ih + 13, { align: 'center' });
      });
      y += ih + 24;
    }
    para('Solid hand: best position reached. Faint outline: goal pose.', { size: 8.5, color: MUTED });
  }

  const withMap = include.painMap && m.has.painMap;
  if (include.symptoms && m.has.symptoms) {
    heading('Symptoms (last 30 days)');
    const top = y;
    const width = withMap ? CW - 150 : CW;
    const lines = symptomLines(m.symptoms, painNow);
    lines.forEach((l) => para(l, { width }));
    if (withMap) {
      const imgs = await Promise.all(HANDS.map((h) => painMapPng(m.regionCounts[h], h)));
      const iw = 60;
      const ih = 112;
      HANDS.forEach((h, i) => {
        const x = W - M - (2 - i) * (iw + 12) + 12;
        doc.addImage(imgs[i], 'PNG', x, top - 8, iw, ih);
        font(8, 'normal', MUTED);
        doc.text(h === 'right' ? 'Right' : 'Left', x + iw / 2, top + ih + 2, { align: 'center' });
      });
      y = Math.max(y, top + ih + 10);
    }
  } else if (withMap) {
    heading('Where symptoms are felt (palm side)');
    const imgs = await Promise.all(HANDS.map((h) => painMapPng(m.regionCounts[h], h)));
    ensure(130);
    HANDS.forEach((h, i) => {
      doc.addImage(imgs[i], 'PNG', M + i * 80, y - 4, 60, 112);
      font(8, 'normal', MUTED);
      doc.text(h === 'right' ? 'Right' : 'Left', M + i * 80 + 30, y + 118, { align: 'center' });
    });
    y += 128;
  }

  if (include.questions) {
    heading('Questions for the appointment');
    for (let i = 0; i < 4; i++) {
      ensure(24);
      y += 18;
      rule(y);
    }
  }

  const pages = doc.getNumberOfPages();
  if (pages > 1) {
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      font(8, 'normal', MUTED);
      doc.text(`Page ${p} of ${pages}`, W - M, H - 30, { align: 'right' });
    }
  }
  return doc;
}
