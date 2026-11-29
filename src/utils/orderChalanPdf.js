import { jsPDF } from "jspdf";

const COLORS = {
  dark: [29, 29, 29],
  accent: [225, 29, 72],
  cream: [243, 239, 231],
  muted: [130, 130, 130],
  line: [222, 220, 214],
};

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 40;

const money = (value) =>
  `BDT ${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
const safeText = (value) => String(value ?? "").replace(/[^\x20-\x7E]/g, "");

const truncate = (text, max) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}...` : text;

const formatDate = (value) => {
  if (!value) return new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const PAYMENT_LABELS = {
  card: "Credit / Debit Card",
  cod: "Cash on Delivery",
};

const DELIVERY_LABELS = {
  standard: "Standard Delivery (3-5 days)",
  express: "Express Delivery (1-2 days)",
  pickup: "Store Pickup",
};

export function downloadOrderChalan(order) {
  if (typeof window === "undefined" || !order) return;
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
  });

  const contentWidth = PAGE.width - MARGIN * 2;
  let y = MARGIN;

  doc.setFillColor(...COLORS.dark);
  doc.rect(0, 0, PAGE.width, 100, "F");

  doc.setFillColor(...COLORS.accent);
  doc.rect(0, 96, PAGE.width, 4, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("COFFEE MERN", MARGIN, 46);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(200, 200, 200);
  doc.text("Artisan Coffee & Roastery - Order Invoice / Delivery Chalan", MARGIN, 62);
  doc.text("support@coffeemern.com | +880 1700-000000", MARGIN, 76);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text("ORDER CHALAN", PAGE.width - MARGIN, 46, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(230, 230, 230);
  const orderIdText = `#${String(order._id || "").slice(-8).toUpperCase()}`;
  doc.text(`Invoice ID: ${orderIdText}`, PAGE.width - MARGIN, 62, { align: "right" });
  doc.text(`Date: ${formatDate(order.createdAt)}`, PAGE.width - MARGIN, 76, { align: "right" });

  y = 125;

  const colWidth = (contentWidth - 20) / 2;

  doc.setFillColor(...COLORS.cream);
  doc.roundedRect(MARGIN, y, colWidth, 92, 6, 6, "F");
  doc.roundedRect(MARGIN + colWidth + 20, y, colWidth, 92, 6, 6, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.accent);
  doc.text("CUSTOMER DETAILS", MARGIN + 14, y + 20);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.dark);
  const name = safeText(
    order.customer?.name ||
      [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(" ") ||
      "Guest Customer"
  );
  doc.text(truncate(name, 36), MARGIN + 14, y + 36);
  doc.text(truncate(safeText(order.customer?.email || "-"), 36), MARGIN + 14, y + 50);
  doc.text(truncate(safeText(order.customer?.phone || "-"), 36), MARGIN + 14, y + 64);
  doc.text(
    truncate(
      safeText(
        [order.shipping?.address || order.customer?.address, order.shipping?.city || order.customer?.city]
          .filter(Boolean)
          .join(", ") || "-"
      ),
      40
    ),
    MARGIN + 14,
    y + 78
  );

  const rightColX = MARGIN + colWidth + 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.accent);
  doc.text("ORDER INFORMATION", rightColX + 14, y + 20);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.dark);
  doc.text(`Payment: ${PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod || "COD"}`, rightColX + 14, y + 36);
  doc.text(`Status: ${String(order.status || "pending").toUpperCase()}`, rightColX + 14, y + 50);
  doc.text(`Delivery: ${DELIVERY_LABELS[order.deliveryMethod] || order.deliveryMethod || "Standard"}`, rightColX + 14, y + 64);
  doc.text(`Items: ${Array.isArray(order.items) ? order.items.length : 0} product(s)`, rightColX + 14, y + 78);

  y += 115;

  const tableHeaderY = y;
  doc.setFillColor(...COLORS.dark);
  doc.rect(MARGIN, tableHeaderY, contentWidth, 24, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);

  const colItem = MARGIN + 12;
  const colPrice = MARGIN + contentWidth - 190;
  const colQty = MARGIN + contentWidth - 110;
  const colTotal = MARGIN + contentWidth - 12;

  doc.text("ITEM DESCRIPTION", colItem, tableHeaderY + 16);
  doc.text("PRICE", colPrice, tableHeaderY + 16, { align: "right" });
  doc.text("QTY", colQty, tableHeaderY + 16, { align: "right" });
  doc.text("TOTAL", colTotal, tableHeaderY + 16, { align: "right" });

  y += 24;

  const items = Array.isArray(order.items) ? order.items : [];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  items.forEach((item, index) => {
    const rowHeight = 22;
    if (index % 2 === 0) {
      doc.setFillColor(252, 251, 249);
      doc.rect(MARGIN, y, contentWidth, rowHeight, "F");
    }

    doc.setDrawColor(...COLORS.line);
    doc.line(MARGIN, y + rowHeight, MARGIN + contentWidth, y + rowHeight);

    doc.setTextColor(...COLORS.dark);
    const itemName = safeText(item.name || item.title || "Product");
    doc.text(truncate(itemName, 40), colItem, y + 15);
    doc.text(money(item.price), colPrice, y + 15, { align: "right" });
    doc.text(String(item.quantity || 1), colQty, y + 15, { align: "right" });
    const itemTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
    doc.text(money(itemTotal), colTotal, y + 15, { align: "right" });

    y += rowHeight;
  });

  y += 15;

  const totalsWidth = 200;
  const totalsX = MARGIN + contentWidth - totalsWidth;

  const subtotal = Number(order.subtotal || order.itemsPrice || 0);
  const delivery = Number(order.deliveryFee || order.shippingPrice || 0);
  const total = Number(order.totalAmount || order.totalPrice || subtotal + delivery);

  const printTotalLine = (label, val, isBold = false, isAccent = false) => {
    doc.setFont("helvetica", isBold ? "bold" : "normal");
    doc.setFontSize(isBold ? 11 : 9);
    doc.setTextColor(...(isAccent ? COLORS.accent : COLORS.dark));
    doc.text(label, totalsX, y);
    doc.text(money(val), MARGIN + contentWidth - 12, y, { align: "right" });
    y += 18;
  };

  printTotalLine("Subtotal:", subtotal);
  printTotalLine("Delivery Fee:", delivery);

  doc.setDrawColor(...COLORS.line);
  doc.line(totalsX, y - 6, MARGIN + contentWidth, y - 6);

  printTotalLine("Grand Total:", total, true, true);

  const footerY = PAGE.height - MARGIN - 30;
  doc.setDrawColor(...COLORS.line);
  doc.line(MARGIN, footerY - 10, MARGIN + contentWidth, footerY - 10);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.muted);
  doc.text(
    "Thank you for shopping with Coffee Mern! Please check all items upon delivery.",
    MARGIN,
    footerY + 6
  );
  doc.text(
    "This is a computer-generated delivery chalan / invoice and requires no physical signature.",
    MARGIN,
    footerY + 18
  );

  const fileName = `chalan-order-${String(order._id || "receipt").slice(-8)}.pdf`;
  doc.save(fileName);
}
