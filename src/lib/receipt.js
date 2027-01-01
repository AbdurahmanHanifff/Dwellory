import { isNative, shareFile } from "./native.js";

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function receiptHtml(rows) {
  return `<!doctype html><meta charset="utf-8"><title>Rent receipt</title><body style="font-family:sans-serif;max-width:480px;margin:40px auto"><h1>Rent receipt</h1><table cellpadding="6">${rows.map(([k, v]) => `<tr><td>${escape(k)}</td><td><b>${escape(v)}</b></td></tr>`).join("")}</table></body>`;
}

export function printReceipt(rows) {
  if (isNative) return shareFile("dwellory-receipt.html", receiptHtml(rows));
  const page = window.open("", "_blank");
  if (!page) return alert("Allow pop-ups to print receipts.");
  page.document.write(receiptHtml(rows));
  page.document.close();
  page.print();
}
