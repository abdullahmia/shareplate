import PDFDocument from 'pdfkit';
import type { ImpactHistoryItem } from './impact.service';

export interface DonationSummaryInput {
  donorName: string;
  donorOrganization: string | null;
  donorRegistration: string | null;
  /** Inclusive `YYYY-MM-DD` dates in `timeZone`. */
  from: string;
  to: string;
  timeZone: string;
  generatedAt: Date;
  handovers: ImpactHistoryItem[];
}

const BRAND = '#047857';
const INK = '#0f172a';
const MUTED = '#475569';
const RULE = '#cbd5e1';
const PANEL = '#f1f5f9';

const MARGIN = 48;
const FOOTER_HEIGHT = 46;
const CELL_PADDING = 6;

const COLUMNS = [
  { key: 'date', label: 'Date', width: 72, align: 'left' },
  { key: 'food', label: 'Food', width: 138, align: 'left' },
  { key: 'recipient', label: 'Recipient organization', width: 159, align: 'left' },
  { key: 'quantity', label: 'Quantity', width: 70, align: 'right' },
  { key: 'meals', label: 'Est. meals', width: 60, align: 'right' },
] as const;

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/**
 * The built-in PDF fonts only cover Latin-1, so other scripts (e.g. a Bangla organization
 * name) would print as garbage; such characters become "?" and the original text stays in
 * the user's dashboard.
 */
function printable(text: string): string {
  return text.replace(/[^\u0009\u000a -~ -ÿ–—‘’“”•…]/g, '?');
}

function formatDay(date: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(typeof date === 'string' ? new Date(date) : date);
}

/** A `YYYY-MM-DD` calendar date as "1 Jan 2026", independent of the server's time zone. */
function formatCalendarDate(value: string) {
  return formatDay(new Date(`${value}T12:00:00Z`), 'UTC');
}

/**
 * Renders the Donor's donation summary (FR-51): who donated, the period, totals, and one row
 * per code-confirmed handover with the Recipient organization's registration number.
 */
export function renderDonationSummaryPdf(input: DonationSummaryInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: {
      Title: `Shareplate Donation Summary ${input.from} to ${input.to}`,
      Author: 'Shareplate',
      Subject: 'Donation summary of completed food handovers',
    },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = MARGIN;
  const width = doc.page.width - MARGIN * 2;
  const bottom = () => doc.page.height - MARGIN - FOOTER_HEIGHT;

  // Header
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(22).text('Shareplate', left, MARGIN);
  doc
    .fillColor(INK)
    .font('Helvetica-Bold')
    .fontSize(14)
    .text('Donation Summary', left, MARGIN + 4, { width, align: 'right' });
  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(9)
    .text('Surplus food shared with verified organizations', left, MARGIN + 24, { width, align: 'right' });
  doc
    .moveTo(left, MARGIN + 44)
    .lineTo(left + width, MARGIN + 44)
    .lineWidth(1.5)
    .strokeColor(BRAND)
    .stroke();

  // Donor and period
  let y = MARGIN + 58;
  const detail = (label: string, value: string) => {
    doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(label, left, y, { width: 90 });
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(printable(value), left + 90, y, {
      width: width - 90,
    });
    y = doc.y + 4;
  };
  detail('Donor', input.donorName);
  if (input.donorOrganization) {
    detail(
      'Business',
      input.donorRegistration
        ? `${input.donorOrganization} (Reg. No. ${input.donorRegistration})`
        : input.donorOrganization,
    );
  }
  detail('Period', `${formatCalendarDate(input.from)} to ${formatCalendarDate(input.to)}`);
  detail('Generated', `${formatDay(input.generatedAt, input.timeZone)} (${input.timeZone})`);

  // Totals
  const totals = input.handovers.reduce(
    (sum, item) => ({ meals: sum.meals + item.estimatedMeals, kg: sum.kg + item.estimatedKg }),
    { meals: 0, kg: 0 },
  );
  const cards = [
    { label: 'Completed handovers', value: number.format(input.handovers.length) },
    { label: 'Estimated meals', value: number.format(Number(totals.meals.toFixed(2))) },
    { label: 'Food saved', value: `${number.format(Number(totals.kg.toFixed(2)))} kg` },
  ];
  y += 8;
  const gap = 10;
  const cardWidth = (width - gap * (cards.length - 1)) / cards.length;
  cards.forEach((card, index) => {
    const x = left + index * (cardWidth + gap);
    doc.roundedRect(x, y, cardWidth, 52, 6).fill(PANEL);
    doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(card.label, x + 10, y + 9, { width: cardWidth - 20 });
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(16).text(card.value, x + 10, y + 24, { width: cardWidth - 20 });
  });
  y += 70;

  // Handover table
  const drawHeader = () => {
    doc.rect(left, y, width, 22).fill(BRAND);
    let x = left;
    for (const column of COLUMNS) {
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(column.label, x + CELL_PADDING, y + 7, { width: column.width - CELL_PADDING * 2, align: column.align });
      x += column.width;
    }
    y += 22;
  };

  if (input.handovers.length === 0) {
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(11)
      .text('No completed handovers in this period.', left, y + 10, { width, align: 'center' });
  } else {
    drawHeader();
    input.handovers.forEach((item, index) => {
      const cells: Record<(typeof COLUMNS)[number]['key'], { main: string; sub?: string }> = {
        date: { main: formatDay(item.completedAt, input.timeZone) },
        food: { main: printable(item.listingTitle), sub: printable(item.category.nameEn) },
        recipient: {
          main: printable(item.counterparty.name),
          sub: item.counterparty.registrationNumber
            ? `Reg. No. ${printable(item.counterparty.registrationNumber)}`
            : undefined,
        },
        quantity: { main: `${number.format(item.quantity)} ${item.unit.code}` },
        meals: { main: number.format(item.estimatedMeals) },
      };

      const cellHeight = (column: (typeof COLUMNS)[number]) => {
        const cell = cells[column.key];
        const inner = column.width - CELL_PADDING * 2;
        doc.font('Helvetica').fontSize(9);
        let height = doc.heightOfString(cell.main, { width: inner });
        if (cell.sub) {
          doc.fontSize(8);
          height += 2 + doc.heightOfString(cell.sub, { width: inner });
        }
        return height;
      };
      const rowHeight = Math.max(...COLUMNS.map(cellHeight)) + CELL_PADDING * 2;

      if (y + rowHeight > bottom()) {
        doc.addPage();
        y = MARGIN;
        drawHeader();
      }
      if (index % 2 === 1) doc.rect(left, y, width, rowHeight).fill('#f8fafc');

      let x = left;
      for (const column of COLUMNS) {
        const cell = cells[column.key];
        const inner = column.width - CELL_PADDING * 2;
        doc
          .fillColor(INK)
          .font('Helvetica')
          .fontSize(9)
          .text(cell.main, x + CELL_PADDING, y + CELL_PADDING, { width: inner, align: column.align });
        if (cell.sub) {
          doc
            .fillColor(MUTED)
            .fontSize(8)
            .text(cell.sub, x + CELL_PADDING, doc.y + 2, { width: inner, align: column.align });
        }
        x += column.width;
      }
      y += rowHeight;
      doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.5).strokeColor(RULE).stroke();
    });

    // Grand total
    if (y + 26 > bottom()) {
      doc.addPage();
      y = MARGIN;
    }
    doc.rect(left, y, width, 24).fill(PANEL);
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(9).text('Total', left + CELL_PADDING, y + 8);
    const mealsColumn = COLUMNS[COLUMNS.length - 1]!;
    doc.text(number.format(Number(totals.meals.toFixed(2))), left + width - mealsColumn.width + CELL_PADDING, y + 8, {
      width: mealsColumn.width - CELL_PADDING * 2,
      align: 'right',
    });
  }

  // Footer with the method note and page numbers on every page
  const range = doc.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page += 1) {
    doc.switchToPage(page);
    const footerTop = doc.page.height - MARGIN - FOOTER_HEIGHT + 12;
    doc.moveTo(left, footerTop).lineTo(left + width, footerTop).lineWidth(0.5).strokeColor(RULE).stroke();
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(7.5)
      .text(
        'Each handover was confirmed at pickup with a one-time code. Meals and weight are estimates from ' +
          "Shareplate's conversion table at the time of each handover.",
        left,
        footerTop + 6,
        { width: width - 70, lineBreak: true, height: FOOTER_HEIGHT },
      );
    doc.text(`Page ${page - range.start + 1} of ${range.count}`, left + width - 70, footerTop + 6, {
      width: 70,
      align: 'right',
      lineBreak: false,
    });
  }

  doc.end();
  return done;
}
