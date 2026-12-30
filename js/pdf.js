/**
 * Hidden Trap Finder AI — Document Input (PDF.js / TXT) & PDF Report Export (jsPDF)
 */

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Extracts text from an uploaded PDF or TXT file with full validation.
 */
async function extractTextFromFile(file) {
  if (!file) {
    throw new Error('No file selected.');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 10 MB size limit. Please upload a smaller agreement.');
  }

  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isTxt = file.type === 'text/plain' || lowerName.endsWith('.txt');

  if (!isPdf && !isTxt) {
    throw new Error('Unsupported file format. Only PDF (.pdf) and TXT (.txt) files are accepted.');
  }

  if (isTxt) {
    const text = await file.text();
    if (!text || !text.trim()) {
      throw new Error('The uploaded TXT file is empty.');
    }
    return text.trim();
  }

  // PDF extraction using PDF.js
  if (typeof pdfjsLib === 'undefined') {
    throw new Error('PDF.js library failed to load (you may be offline). Please paste the text or upload a .txt file.');
  }

  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    let fullText = '';
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(' ');
      fullText += pageText + '\n\n';
    }

    const cleaned = fullText.trim();
    if (!cleaned) {
      throw new Error('No readable text could be extracted from this PDF (it may be scanned/image-only). Please paste the agreement text manually.');
    }
    return cleaned;
  } catch (err) {
    if (err?.name === 'PasswordException') {
      throw new Error('This PDF is password-protected. Please unlock it or paste the agreement text manually.');
    }
    if (err?.name === 'InvalidPDFException') {
      throw new Error('The PDF file appears to be corrupted or invalid.');
    }
    throw new Error(err?.message || 'Failed to extract text from the PDF file.');
  }
}

/**
 * Generates and downloads a formatted PDF report using jsPDF.
 */
function downloadAnalysisPdfReport(report) {
  if (typeof window.jspdf === 'undefined' || !window.jspdf.jsPDF) {
    throw new Error('jsPDF library is unavailable right now. Please check your internet connection and try again.');
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Header Banner
  doc.setFillColor(23, 37, 84); // #172554 Navy
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Hidden Trap Finder AI', margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Terms & Conditions Translator — Document Analysis Report', margin, 56);
  y = 108;

  // Metadata Box
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Document Metadata', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const metaLines = [
    `Filename: ${report.filename || 'Pasted Agreement'}`,
    `Analysis Date: ${new Date(report.timestamp).toLocaleString()}`,
    `Analysis Mode: ${report.mode === 'raw' ? 'Raw AI Mode (V0)' : 'Guardrailed AI Mode (V1)'}`,
    `Engine Source: ${report.engine_source === 'gemini_api' ? 'Google Gemini API' : 'Offline Demo Rule-Based Engine'}`
  ];
  metaLines.forEach(line => {
    doc.text(line, margin, y);
    y += 14;
  });
  y += 10;

  // Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Document Summary', margin, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const summaryText = report.guardrailed?.document_summary || report.raw?.raw_summary || 'No summary available.';
  const summaryWrapped = doc.splitTextToSize(summaryText, maxWidth);
  ensureSpace(summaryWrapped.length * 13 + 12);
  doc.text(summaryWrapped, margin, y);
  y += summaryWrapped.length * 13 + 18;

  // Categories
  const categoryLabels = [
    { key: 'hidden_charges', title: '1. HIDDEN CHARGES' },
    { key: 'data_privacy', title: '2. DATA / PRIVACY' },
    { key: 'lock_in_exit', title: '3. LOCK-IN / EXIT' }
  ];

  const categories = report.guardrailed?.categories;
  if (categories) {
    categoryLabels.forEach(({ key, title }) => {
      ensureSpace(45);
      doc.setFillColor(238, 242, 255); // #EEF2FF
      doc.rect(margin, y - 12, maxWidth, 22, 'F');
      doc.setTextColor(23, 37, 84);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      const findings = categories[key]?.findings || [];
      doc.text(`${title} (${findings.length})`, margin + 8, y + 3);
      y += 24;

      if (findings.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(100, 116, 139);
        doc.setFontSize(9.5);
        doc.text('Not mentioned in the provided document.', margin + 8, y);
        y += 22;
        return;
      }

      findings.forEach((f, idx) => {
        ensureSpace(78);
        const riskColor = f.risk_level === 'High' ? [220, 38, 38] : f.risk_level === 'Medium' ? [217, 119, 6] : [22, 163, 74];
        doc.setTextColor(...riskColor);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(`Finding ${idx + 1}  •  Risk: ${f.risk_level}  •  ${f.finding_type}`, margin + 6, y);
        y += 14;

        doc.setTextColor(30, 41, 59);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.8);
        const quoteLines = doc.splitTextToSize(`"${f.original_clause}"`, maxWidth - 14);
        ensureSpace(quoteLines.length * 11 + 36);
        doc.text(quoteLines, margin + 10, y);
        y += quoteLines.length * 11 + 6;

        doc.setFont('helvetica', 'normal');
        const expLines = doc.splitTextToSize(`Explanation: ${f.simple_explanation}`, maxWidth - 14);
        doc.text(expLines, margin + 10, y);
        y += expLines.length * 11 + 4;

        const actLines = doc.splitTextToSize(`Recommended Action: ${f.recommended_action}`, maxWidth - 14);
        doc.text(actLines, margin + 10, y);
        y += actLines.length * 11 + 14;
      });
    });
  }

  // Disclaimer
  ensureSpace(64);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Legal Disclaimer & Limitations', margin, y);
  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const disclaimer =
    'This application is an AI-powered document understanding tool intended for educational and informational purposes only. It does not provide professional legal advice and does not replace consultation with a qualified legal professional. AI and rule-based analysis may miss important conditions. Always review the original agreement before signing.';
  const discLines = doc.splitTextToSize(disclaimer, maxWidth);
  doc.text(discLines, margin, y);

  const safeName = (report.filename || 'agreement').replace(/[^a-z0-9_-]/gi, '_').slice(0, 40);
  doc.save(`HiddenTrapFinder_Report_${safeName}.pdf`);
}
