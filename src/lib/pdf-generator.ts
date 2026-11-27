import jsPDF from "jspdf";
import { InvoiceFormData, InvoiceSummary, ENTERPRISE_DETAILS } from "@/types/invoice";
import { supabase } from "@/integrations/supabase/client";
import logoAsset from "@/assets/kalyani-logo.jpeg.asset.json";

const loadLogoDataUrl = async (): Promise<string | null> => {
  try {
    const res = await fetch(logoAsset.url);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    console.error("Failed to load logo", e);
    return null;
  }
};

export const generateInvoicePDF = async (
  formData: InvoiceFormData,
  summary: InvoiceSummary,
  userId?: string
): Promise<boolean> => {
  console.log("Starting PDF generation with data:", { formData, summary, userId });

  // Get sequential invoice number
  let invoiceNumber = 1;
  try {
    if (userId) {
      const { count } = await supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);
      invoiceNumber = (count || 0) + 1;
    } else {
      const existingInvoices = JSON.parse(localStorage.getItem('invoiceHistory') || '[]');
      invoiceNumber = existingInvoices.length + 1;
    }
  } catch (error) {
    console.error('Error getting invoice count:', error);
  }

  const invoiceNoFormatted = `KD-${new Date().getFullYear().toString().slice(-2)}${(new Date().getFullYear() + 1).toString().slice(-2)}-${invoiceNumber.toString().padStart(6, '0')}`;
  const now = new Date();
  const dateFormatted = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

  // A5 format: 148mm x 210mm
  const pdf = new jsPDF({
    format: 'a5',
    unit: 'mm'
  });

  const pageWidth = pdf.internal.pageSize.width; // 148
  const pageHeight = pdf.internal.pageSize.height; // 210
  const margin = 7;
  const fullWidth = pageWidth - 2 * margin; // 134mm

  // Outer border enclosing the invoice page
  pdf.setDrawColor(0, 0, 0);
  pdf.setLineWidth(0.4);
  pdf.rect(margin, margin, fullWidth, pageHeight - 2 * margin);

  let yPos = margin;

  // 1. Header Section
  // Logo top-right
  const logoDataUrl = await loadLogoDataUrl();
  if (logoDataUrl) {
    const logoW = 20;
    const logoH = 14;
    try {
      pdf.addImage(logoDataUrl, "JPEG", margin + fullWidth - logoW - 2, yPos + 2, logoW, logoH);
    } catch (e) {
      console.error("addImage failed", e);
    }
  }

  // Centered Header text
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(0, 0, 0);
  pdf.text("TAX INVOICE", margin + fullWidth / 2, yPos + 5, { align: "center" });

  pdf.setFontSize(13);
  pdf.text(ENTERPRISE_DETAILS.businessName.toUpperCase(), margin + fullWidth / 2, yPos + 10.5, { align: "center" });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(6.5);
  const headerSub = `${ENTERPRISE_DETAILS.businessAddress}, Mob. : ${ENTERPRISE_DETAILS.businessPhone}`;
  pdf.text(headerSub, margin + fullWidth / 2, yPos + 14.5, { align: "center" });

  yPos += 17;

  // Horizontal divider for GST & FSSAI
  pdf.setLineWidth(0.3);
  pdf.line(margin, yPos, margin + fullWidth, yPos);

  // GST & FSSAI Banner Row
  const bannerH = 5;
  pdf.setFontSize(6.5);
  pdf.setFont("helvetica", "bold");
  pdf.text(`GST No. : ${ENTERPRISE_DETAILS.gstNumber}`, margin + 2, yPos + 3.5);
  pdf.text(`FSSAI No. : ${ENTERPRISE_DETAILS.foodLicenseNumber}`, margin + fullWidth - 2, yPos + 3.5, { align: "right" });

  yPos += bannerH;
  pdf.line(margin, yPos, margin + fullWidth, yPos);

  // 2. Party Details & Invoice Metadata Split Section
  const partyBoxH = 26;
  const leftColW = 82; // Bill To Party
  const rightColW = fullWidth - leftColW; // Invoice Metadata

  // Vertical split line
  pdf.line(margin + leftColW, yPos, margin + leftColW, yPos + partyBoxH);

  // Left side: Bill To/Ship To Party Details
  pdf.setFontSize(6.5);
  pdf.setFont("helvetica", "bold");
  pdf.text("Bill To/Ship To Party Details", margin + 2, yPos + 3.5);

  pdf.setFontSize(8);
  pdf.setFont("helvetica", "bold");
  pdf.text((formData.clientName || "").toUpperCase(), margin + 2, yPos + 7.5);

  pdf.setFontSize(6.5);
  pdf.setFont("helvetica", "normal");

  const addrLines = pdf.splitTextToSize((formData.clientAddress || "").trim(), leftColW - 4);
  let addrY = yPos + 11;
  addrLines.slice(0, 2).forEach((line: string) => {
    pdf.text(line, margin + 2, addrY);
    addrY += 3;
  });

  pdf.text(`Mo. ${formData.clientPhone || ""}`, margin + 2, yPos + 17.5);
  
  let gstLine = `GST No. ${formData.clientGstNumber || ""}`;
  pdf.text(gstLine, margin + 2, yPos + 21);
  pdf.setFont("helvetica", "bold");
  pdf.text(`Place of Supply : KARNATAKA`, margin + 2, yPos + 24.5);

  // Right side: Invoice Details
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.text(`Invoice No. ${invoiceNoFormatted}`, margin + leftColW + 2, yPos + 4.5);

  pdf.setLineWidth(0.2);
  pdf.line(margin + leftColW, yPos + 6.5, margin + fullWidth, yPos + 6.5);

  pdf.setFontSize(6.5);
  pdf.text(`Invoice Date : ${dateFormatted}`, margin + leftColW + 2, yPos + 10.5);
  pdf.line(margin + leftColW, yPos + 12.5, margin + fullWidth, yPos + 12.5);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.5);
  pdf.text(`State : Karnataka`, margin + leftColW + 2, yPos + 16.5);
  pdf.text(`Vehicle No : ${ENTERPRISE_DETAILS.vehicleNumber}`, margin + leftColW + 2, yPos + 20.5);

  yPos += partyBoxH;
  pdf.setLineWidth(0.3);
  pdf.line(margin, yPos, margin + fullWidth, yPos);

  // 3. Items Table Columns
  // Full width = 134 mm
  const colWidths = {
    sr: 7,
    product: 45,
    qty: 8,
    uom: 9,
    amount: 14,
    taxable: 14,
    gstPct: 9,
    gstAmt: 12,
    total: 16
  };

  const colX = {
    sr: margin,
    product: margin + colWidths.sr,
    qty: margin + colWidths.sr + colWidths.product,
    uom: margin + colWidths.sr + colWidths.product + colWidths.qty,
    amount: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom,
    taxable: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount,
    gstPct: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount + colWidths.taxable,
    gstAmt: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount + colWidths.taxable + colWidths.gstPct,
    total: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount + colWidths.taxable + colWidths.gstPct + colWidths.gstAmt
  };

  const tableHeaderH = 7;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(5.5);

  pdf.text("Sr.\nNo.", colX.sr + colWidths.sr / 2, yPos + 2.5, { align: "center" });
  pdf.text("Product Name", colX.product + 2, yPos + 4.5);
  pdf.text("Qty", colX.qty + colWidths.qty / 2, yPos + 4.5, { align: "center" });
  pdf.text("UOM", colX.uom + colWidths.uom / 2, yPos + 4.5, { align: "center" });
  pdf.text("Amount", colX.amount + colWidths.amount - 1.5, yPos + 4.5, { align: "right" });
  pdf.text("Taxable Amt.", colX.taxable + colWidths.taxable - 1.5, yPos + 4.5, { align: "right" });
  pdf.text("GST %", colX.gstPct + colWidths.gstPct / 2, yPos + 4.5, { align: "center" });
  pdf.text("GST Amt", colX.gstAmt + colWidths.gstAmt - 1.5, yPos + 4.5, { align: "right" });
  pdf.text("Total", colX.total + colWidths.total - 1.5, yPos + 4.5, { align: "right" });

  yPos += tableHeaderH;
  pdf.line(margin, yPos, margin + fullWidth, yPos);

  // Vertical header column divider lines
  const drawColLines = (topY: number, bottomY: number) => {
    Object.values(colX).slice(1).forEach((x) => {
      pdf.line(x, topY, x, bottomY);
    });
  };

  drawColLines(yPos - tableHeaderH, yPos);

  // Table Body Rows
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(5.5);

  let totalQty = 0;
  let totalTaxable = 0;
  let totalGstAmt = 0;
  let grandTotal = 0;

  const tableStartY = yPos;

  formData.items.forEach((item, index) => {
    totalQty += Number(item.quantity || 0);
    totalTaxable += Number(item.amount || 0);
    totalGstAmt += Number(item.gstAmount || 0);
    grandTotal += Number(item.totalAmount || 0);

    // Combine Product Name with HSN in brackets as requested: e.g. "BADAM MILK --180ML ( 22029990 )"
    const displayDesc = item.hsnCode && item.hsnCode.trim()
      ? `${item.description} ( ${item.hsnCode.trim()} )`
      : item.description;

    const descLines = pdf.splitTextToSize(displayDesc, colWidths.product - 3);
    const rowH = Math.max(5.5, descLines.length * 3 + 2);

    const midY = yPos + 3.5;

    pdf.text((index + 1).toString(), colX.sr + colWidths.sr / 2, midY, { align: "center" });
    pdf.text(descLines, colX.product + 1.5, yPos + 3);
    pdf.text((item.quantity || 0).toString(), colX.qty + colWidths.qty / 2, midY, { align: "center" });
    pdf.text(item.uom || "case", colX.uom + colWidths.uom / 2, midY, { align: "center" });
    pdf.text((item.rate || 0).toFixed(2), colX.amount + colWidths.amount - 1.5, midY, { align: "right" });
    pdf.text((item.amount || 0).toFixed(2), colX.taxable + colWidths.taxable - 1.5, midY, { align: "right" });
    pdf.text(`${item.gstRate || 0}`, colX.gstPct + colWidths.gstPct / 2, midY, { align: "center" });
    pdf.text((item.gstAmount || 0).toFixed(2), colX.gstAmt + colWidths.gstAmt - 1.5, midY, { align: "right" });
    pdf.text((item.totalAmount || 0).toFixed(2), colX.total + colWidths.total - 1.5, midY, { align: "right" });

    yPos += rowH;
    pdf.line(margin, yPos, margin + fullWidth, yPos);
    drawColLines(yPos - rowH, yPos);
  });

  // Total Summary Row
  const totalRowH = 6;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(6);

  pdf.text("TOTAL:", colX.product + colWidths.product - 2, yPos + 4, { align: "right" });
  pdf.text(totalQty.toString(), colX.qty + colWidths.qty / 2, yPos + 4, { align: "center" });
  pdf.text(`₹${totalTaxable.toFixed(2)}`, colX.taxable + colWidths.taxable - 1.5, yPos + 4, { align: "right" });
  pdf.text(`₹${totalGstAmt.toFixed(2)}`, colX.gstAmt + colWidths.gstAmt - 1.5, yPos + 4, { align: "right" });
  pdf.text(`₹${grandTotal.toFixed(2)}`, colX.total + colWidths.total - 1.5, yPos + 4, { align: "right" });

  yPos += totalRowH;
  pdf.line(margin, yPos, margin + fullWidth, yPos);
  drawColLines(yPos - totalRowH, yPos);

  // 4. Footer Section: Bank Details (Left) & Authorised Signatory (Right)
  const footerH = pageHeight - margin - yPos;
  const bankBoxW = 75;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(6.5);
  pdf.text("Bank Details :", margin + 3, yPos + 5);

  pdf.setFontSize(6);
  pdf.text(`Bank Name : ${ENTERPRISE_DETAILS.bankName}`, margin + 3, yPos + 9);
  pdf.text(`Account No : ${ENTERPRISE_DETAILS.accountNumber}`, margin + 3, yPos + 13);
  pdf.text(`IFSC Code : ${ENTERPRISE_DETAILS.ifscCode}`, margin + 3, yPos + 17);

  // Authorised Signatory Right
  pdf.setFontSize(8);
  pdf.setFont("helvetica", "bold");
  pdf.text(ENTERPRISE_DETAILS.businessName.toUpperCase(), margin + fullWidth - 15, yPos + 8, { align: "right" });

  pdf.setFontSize(7);
  pdf.setFont("helvetica", "normal");
  pdf.text("Authorised Signatory", margin + fullWidth - 15, pageHeight - margin - 5, { align: "right" });

  // Save to database & localStorage
  try {
    if (userId) {
      await supabase.from('invoices').insert({
        user_id: userId,
        invoice_number: invoiceNoFormatted,
        business_name: ENTERPRISE_DETAILS.businessName,
        client_name: formData.clientName,
        total_amount: grandTotal,
        invoice_data: JSON.parse(JSON.stringify({
          formData,
          summary,
          invoiceNumber: invoiceNoFormatted,
          createdAt: new Date().toISOString()
        }))
      });
    }

    const invoiceData = {
      id: invoiceNoFormatted,
      clientName: formData.clientName,
      date: new Date().toISOString().split('T')[0],
      total: grandTotal,
      createdAt: new Date().toISOString()
    };
    
    const existingInvoices = JSON.parse(localStorage.getItem('invoiceHistory') || '[]');
    const updatedInvoices = [invoiceData, ...existingInvoices];
    localStorage.setItem('invoiceHistory', JSON.stringify(updatedInvoices));

    const fileName = `Invoice_${invoiceNoFormatted}_${(formData.clientName || "Client").replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
    pdf.save(fileName);
    return true;
  } catch (error) {
    console.error('Error saving invoice:', error);
    const fileName = `Invoice_${invoiceNoFormatted}_${(formData.clientName || "Client").replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
    pdf.save(fileName);
    return false;
  }
};
