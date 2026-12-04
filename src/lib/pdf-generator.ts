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

  const invoiceNoFormatted = `KG-${new Date().getFullYear().toString().slice(-2)}${(new Date().getFullYear() + 1).toString().slice(-2)}-${invoiceNumber.toString().padStart(6, '0')}`;
  const now = new Date();
  const dateFormatted = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

  // A5 format: 148mm x 210mm
  const pdf = new jsPDF({
    format: 'a5',
    unit: 'mm'
  });

  const pageWidth = pdf.internal.pageSize.width; // 148
  const pageHeight = pdf.internal.pageSize.height; // 210
  const margin = 5;
  const fullWidth = pageWidth - 2 * margin; // 138mm

  const drawPageBorder = () => {
    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(0.4);
    pdf.rect(margin, margin, fullWidth, pageHeight - 2 * margin);
  };

  drawPageBorder();

  let yPos = margin;

  // 1. Header Section
  // Logo top-right
  const logoDataUrl = await loadLogoDataUrl();
  if (logoDataUrl) {
    const logoW = 19;
    const logoH = 14;
    try {
      pdf.addImage(logoDataUrl, "JPEG", margin + fullWidth - logoW - 2, yPos + 2, logoW, logoH);
    } catch (e) {
      console.error("addImage failed", e);
    }
  }

  // Centered Header text (shifted slightly left of logo on small A5 so it never overlaps)
  const headerCenterX = margin + (fullWidth - 18) / 2 + 6;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);
  pdf.text("TAX INVOICE", headerCenterX, yPos + 5.5, { align: "center" });

  pdf.setFontSize(15);
  pdf.text(ENTERPRISE_DETAILS.businessName.toUpperCase(), headerCenterX, yPos + 11.5, { align: "center" });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  const headerSub = `${ENTERPRISE_DETAILS.businessAddress}, Mob. : ${ENTERPRISE_DETAILS.businessPhone}`;
  pdf.text(headerSub, margin + fullWidth / 2, yPos + 16, { align: "center" });

  yPos += 18.5;

  // Horizontal divider for GST & FSSAI
  pdf.setLineWidth(0.3);
  pdf.line(margin, yPos, margin + fullWidth, yPos);

  // GST, GOPAL CHIPS badge & FSSAI Banner Row
  const bannerH = 7;
  pdf.setFontSize(7);
  pdf.setFont("helvetica", "bold");
  pdf.text(`GST No. : ${ENTERPRISE_DETAILS.gstNumber}`, margin + 2, yPos + 4.6);

  const badgeText = "GOPAL CHIPS";
  pdf.setFontSize(7.2);
  const badgeW = pdf.getTextWidth(badgeText) + 4;
  const badgeH = 4.6;
  const badgeX = margin + fullWidth / 2 - badgeW / 2;
  const badgeY = yPos + (bannerH - badgeH) / 2;
  pdf.setLineWidth(0.35);
  pdf.roundedRect(badgeX, badgeY, badgeW, badgeH, 0.8, 0.8);
  pdf.text(badgeText, margin + fullWidth / 2, yPos + 4.6, { align: "center" });

  pdf.setFontSize(7);
  pdf.setLineWidth(0.3);
  pdf.text(`FSSAI No. : ${ENTERPRISE_DETAILS.foodLicenseNumber}`, margin + fullWidth - 2, yPos + 4.6, { align: "right" });

  yPos += bannerH;
  pdf.line(margin, yPos, margin + fullWidth, yPos);

  // 2. Party Details & Invoice Metadata Split Section
  const partyBoxH = 29;
  const leftColW = 83; // Bill To Party

  // Vertical split line
  pdf.line(margin + leftColW, yPos, margin + leftColW, yPos + partyBoxH);

  // Left side: Bill To/Ship To Party Details
  pdf.setFontSize(7.5);
  pdf.setFont("helvetica", "bold");
  pdf.text("Bill To/Ship To Party Details", margin + 2, yPos + 4);

  pdf.setFontSize(9.5);
  pdf.setFont("helvetica", "bold");
  pdf.text((formData.clientName || "").toUpperCase(), margin + 2, yPos + 8.5);

  pdf.setFontSize(7.5);
  pdf.setFont("helvetica", "normal");

  const addrLines = pdf.splitTextToSize((formData.clientAddress || "").trim(), leftColW - 4);
  let addrY = yPos + 12.5;
  addrLines.slice(0, 2).forEach((line: string) => {
    pdf.text(line, margin + 2, addrY);
    addrY += 3.5;
  });

  pdf.text(`Mo. ${formData.clientPhone || ""}`, margin + 2, yPos + 20);
  pdf.text(`GST No. ${formData.clientGstNumber || ""}`, margin + 2, yPos + 23.8);

  pdf.setFont("helvetica", "bold");
  pdf.text(`Place of Supply : KARNATAKA`, margin + 2, yPos + 27.5);

  // Right side: Invoice Details
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.text(`Invoice No. ${invoiceNoFormatted}`, margin + leftColW + 2, yPos + 5);

  pdf.setLineWidth(0.2);
  pdf.line(margin + leftColW, yPos + 7.5, margin + fullWidth, yPos + 7.5);

  pdf.setFontSize(7.5);
  pdf.text(`Invoice Date : ${dateFormatted}`, margin + leftColW + 2, yPos + 12);
  pdf.line(margin + leftColW, yPos + 14.5, margin + fullWidth, yPos + 14.5);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.text(`State : Karnataka`, margin + leftColW + 2, yPos + 19.5);
  pdf.text(`Vehicle No : ${ENTERPRISE_DETAILS.vehicleNumber}`, margin + leftColW + 2, yPos + 24.5);

  yPos += partyBoxH;
  pdf.setLineWidth(0.3);
  pdf.line(margin, yPos, margin + fullWidth, yPos);

  // 3. Items Table Columns (Taxable Amt. and GST % removed; CGST and SGST % added; GST Amt kept)
  // Full width = 138 mm
  const colWidths = {
    sr: 7,
    product: 46,
    qty: 8,
    uom: 9,
    amount: 16,
    cgst: 10.5,
    sgst: 10.5,
    gstAmt: 14,
    total: 17
  };

  const colX = {
    sr: margin,
    product: margin + colWidths.sr,
    qty: margin + colWidths.sr + colWidths.product,
    uom: margin + colWidths.sr + colWidths.product + colWidths.qty,
    amount: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom,
    cgst: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount,
    sgst: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount + colWidths.cgst,
    gstAmt: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount + colWidths.cgst + colWidths.sgst,
    total: margin + colWidths.sr + colWidths.product + colWidths.qty + colWidths.uom + colWidths.amount + colWidths.cgst + colWidths.sgst + colWidths.gstAmt
  };

  const drawColLines = (topY: number, bottomY: number) => {
    Object.values(colX).slice(1).forEach((x) => {
      pdf.line(x, topY, x, bottomY);
    });
  };

  const drawTableHeader = () => {
    const tableHeaderH = 8;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);

    pdf.text("Sr.\nNo.", colX.sr + colWidths.sr / 2, yPos + 3.2, { align: "center" });
    pdf.text("Product Name", colX.product + 1.5, yPos + 5);
    pdf.text("Qty", colX.qty + colWidths.qty / 2, yPos + 5, { align: "center" });
    pdf.text("UOM", colX.uom + colWidths.uom / 2, yPos + 5, { align: "center" });
    pdf.text("Amount", colX.amount + colWidths.amount - 1.5, yPos + 5, { align: "right" });
    pdf.text("CGST", colX.cgst + colWidths.cgst / 2, yPos + 5, { align: "center" });
    pdf.text("SGST", colX.sgst + colWidths.sgst / 2, yPos + 5, { align: "center" });
    pdf.text("GST Amt", colX.gstAmt + colWidths.gstAmt - 1.5, yPos + 5, { align: "right" });
    pdf.text("Total", colX.total + colWidths.total - 1.5, yPos + 5, { align: "right" });

    yPos += tableHeaderH;
    pdf.line(margin, yPos, margin + fullWidth, yPos);
    drawColLines(yPos - tableHeaderH, yPos);
  };

  drawTableHeader();

  // Table Body Rows
  let totalQty = 0;
  let totalGstAmt = 0;
  let grandTotal = 0;

  formData.items.forEach((item, index) => {
    totalQty += Number(item.quantity || 0);
    totalGstAmt += Number(item.gstAmount || 0);
    grandTotal += Number(item.totalAmount || 0);

    const displayDesc = item.hsnCode && item.hsnCode.trim()
      ? `${item.description} ( ${item.hsnCode.trim()} )`
      : item.description;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    const descLines = pdf.splitTextToSize(displayDesc, colWidths.product - 3);
    const rowH = Math.max(6.5, descLines.length * 3.4 + 2.5);

    if (yPos + rowH > pageHeight - margin - 32) {
      pdf.addPage();
      drawPageBorder();
      yPos = margin;
      drawTableHeader();
    }

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    const midY = yPos + 4.3;
    const halfGstPct = (Number(item.gstRate || 0) / 2);
    const halfGstStr = `${Number.isInteger(halfGstPct) ? halfGstPct : halfGstPct.toFixed(1)}%`;

    pdf.text((index + 1).toString(), colX.sr + colWidths.sr / 2, midY, { align: "center" });
    pdf.text(descLines, colX.product + 1.5, yPos + 3.8);
    pdf.text((item.quantity || 0).toString(), colX.qty + colWidths.qty / 2, midY, { align: "center" });
    pdf.text(item.uom || "case", colX.uom + colWidths.uom / 2, midY, { align: "center" });
    pdf.text((item.rate || 0).toFixed(2), colX.amount + colWidths.amount - 1.5, midY, { align: "right" });
    pdf.text(halfGstStr, colX.cgst + colWidths.cgst / 2, midY, { align: "center" });
    pdf.text(halfGstStr, colX.sgst + colWidths.sgst / 2, midY, { align: "center" });
    pdf.text((item.gstAmount || 0).toFixed(2), colX.gstAmt + colWidths.gstAmt - 1.5, midY, { align: "right" });
    pdf.text((item.totalAmount || 0).toFixed(2), colX.total + colWidths.total - 1.5, midY, { align: "right" });

    yPos += rowH;
    pdf.line(margin, yPos, margin + fullWidth, yPos);
    drawColLines(yPos - rowH, yPos);
  });

  // Total Summary Row (no ₹ symbol — jsPDF helvetica renders ₹ as ¹ and breaks alignment)
  const totalRowH = 7;
  if (yPos + totalRowH > pageHeight - margin - 28) {
    pdf.addPage();
    drawPageBorder();
    yPos = margin;
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);

  pdf.text("TOTAL:", colX.product + colWidths.product - 2, yPos + 4.8, { align: "right" });
  pdf.text(totalQty.toString(), colX.qty + colWidths.qty / 2, yPos + 4.8, { align: "center" });
  pdf.text(totalGstAmt.toFixed(2), colX.gstAmt + colWidths.gstAmt - 1.5, yPos + 4.8, { align: "right" });
  pdf.text(grandTotal.toFixed(2), colX.total + colWidths.total - 1.5, yPos + 4.8, { align: "right" });

  yPos += totalRowH;
  pdf.line(margin, yPos, margin + fullWidth, yPos);
  drawColLines(yPos - totalRowH, yPos);

  // 4. Footer Section: Bank Details (Left) & Authorised Signatory (Right)
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.text("Bank Details :", margin + 3, yPos + 5.5);

  pdf.setFontSize(7.5);
  pdf.text(`Bank Name : ${ENTERPRISE_DETAILS.bankName}`, margin + 3, yPos + 10);
  pdf.text(`Account No : ${ENTERPRISE_DETAILS.accountNumber}`, margin + 3, yPos + 14.5);
  pdf.text(`IFSC Code : ${ENTERPRISE_DETAILS.ifscCode}`, margin + 3, yPos + 19);

  // Authorised Signatory Right — proper signing gap below business name
  const sigRightX = margin + fullWidth - 6;
  pdf.setFontSize(9);
  pdf.setFont("helvetica", "bold");
  pdf.text(ENTERPRISE_DETAILS.businessName.toUpperCase(), sigRightX, yPos + 6.5, { align: "right" });

  const sigLineY = yPos + 21;
  pdf.setLineWidth(0.3);
  pdf.line(sigRightX - 38, sigLineY, sigRightX, sigLineY);

  pdf.setFontSize(8);
  pdf.setFont("helvetica", "normal");
  pdf.text("Authorised Signatory", sigRightX - 19, sigLineY + 4, { align: "center" });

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
