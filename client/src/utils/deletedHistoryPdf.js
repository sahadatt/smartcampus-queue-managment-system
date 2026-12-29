import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

function formatTimeOnly(raw, fallback) {
  if (raw) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    }
  }
  return fallback || '—';
}

function formatStatusAtDeletion(raw) {
  const normalized = String(raw || '').trim().toLowerCase();
  if (normalized === 'completed') return { label: 'Completed', text: [21, 128, 61], fill: [220, 252, 231] };
  if (normalized === 'serving') return { label: 'Serving', text: [15, 118, 110], fill: [204, 251, 241] };
  if (normalized === 'waiting') return { label: 'Waiting', text: [29, 78, 216], fill: [219, 234, 254] };
  if (normalized === 'cancelled') return { label: 'Cancelled', text: [185, 28, 28], fill: [254, 226, 226] };
  return { label: 'Unknown', text: [100, 116, 139], fill: [241, 245, 249] };
}

export function downloadDeletedHistoryPdf({ collegeName, counter, deletedHistory }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setDisplayMode('fullpage', 'single');
  const now = new Date();
  const dateIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const generatedLabel = `${now.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })}, ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`;

  const resolvedCollege = collegeName || counter?.collegeName || "St. Xavier's Institute of Technology";
  const counterLabel = `${counter?.number || 'Counter 02'} — ${counter?.name || 'Tuition & Exam Fees'}`;
  const records = Array.isArray(deletedHistory) ? deletedHistory : [];

  // Document Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('SmartCampus – Deleted History Report', 24, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`College: ${resolvedCollege}`, 24, 55);
  doc.text(`Counter: ${counterLabel}`, 24, 69);
  doc.text(`Generated: ${generatedLabel}   |   Total Records: ${records.length}`, 24, 83);

  doc.setDrawColor(226, 232, 240);
  doc.line(24, 93, doc.internal.pageSize.getWidth() - 24, 93);

  const rowStatuses = records.map((r) => formatStatusAtDeletion(r.statusAtDeletion));

  const body = records.map((r, idx) => [
    r.id || '—',
    r.name || '—',
    r.mobile || '—',
    r.enrollment || '—',
    r.dept || '—',
    r.year || '—',
    r.purpose || '—',
    formatTimeOnly(r.generatedAt, r.generatedTime),
    r.time || formatTimeOnly(r.deletedAt, '—'),
    rowStatuses[idx].label,
    r.reason || 'Deleted'
  ]);

  autoTable(doc, {
    startY: 104,
    margin: { left: 24, right: 24, top: 40, bottom: 38 },
    head: [[
      'Token No.',
      'Student Name',
      'Mobile No.',
      'Enrollment No.',
      'Dept.',
      'Year',
      'Purpose of Visit',
      'Generated',
      'Deleted',
      'Status at Deletion',
      'Reason'
    ]],
    body: body.length > 0 ? body : [['—', 'No deleted history records found.', '—', '—', '—', '—', '—', '—', '—', '—', '—']],
    showHead: 'everyPage',
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: 3,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.4,
      overflow: 'linebreak'
    },
    headStyles: {
      fillColor: [185, 28, 28],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 38 },
      1: { cellWidth: 62 },
      2: { cellWidth: 50 },
      3: { cellWidth: 60 },
      4: { cellWidth: 42 },
      5: { cellWidth: 42 },
      6: { cellWidth: 64 },
      7: { cellWidth: 44 },
      8: { cellWidth: 44 },
      9: { cellWidth: 48, halign: 'center', fontStyle: 'bold' },
      10: { cellWidth: 53 }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 9 && records.length > 0) {
        const st = rowStatuses[data.row.index];
        if (st) {
          data.cell.styles.textColor = st.text;
          data.cell.styles.fillColor = st.fill;
        }
      }
    }
  });

  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - 24,
      pageHeight - 18,
      { align: 'right' }
    );
  }

  const fileName = `SmartCampus_Deleted_History_${dateIso}.pdf`;
  const pdfBlob = doc.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  doc.save(fileName);
  return fileName;
}
