import fs from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";

const DATA_DIR = path.resolve(process.env.AMARISTO_DATA_DIR ?? path.join(process.cwd(), "apps", "api", "data"));
const DOC_DIR = path.join(DATA_DIR, "documents");

function escapePdfText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[()\\]/g, "\\$&")
    .replace(/[^\x20-\x7e]/g, "")
    .slice(0, 100);
}

export function createPdfDocument(title: string, lines: string[]): { id: string; url: string; filename: string } {
  if (!fs.existsSync(DOC_DIR)) fs.mkdirSync(DOC_DIR, { recursive: true });
  const contentLines = ["Comercial Amaristo", title, "=".repeat(60), "", ...lines];
  const maxLines = Math.min(contentLines.length, 52);
  const streamOps: string[] = ["BT", "/F1 10 Tf", "50 780 Td", "14 TL"];
  for (let i = 0; i < maxLines; i++) {
    const text = escapePdfText(contentLines[i]);
    if (i === 0) streamOps.push("/F1 16 Tf", `(${text}) Tj`, "T*", "/F1 10 Tf");
    else if (i === 1) streamOps.push("/F1 12 Tf", `(${text}) Tj`, "T*", "/F1 10 Tf");
    else streamOps.push(`(${text}) Tj`, "T*");
  }
  streamOps.push("ET");
  const stream = streamOps.join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((obj, idx) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${idx + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const id = nanoid(24);
  const filename = `Comercial-Amaristo-${id.slice(0, 8)}.pdf`;
  fs.writeFileSync(path.join(DOC_DIR, `${id}.pdf`), pdf, "latin1");
  const baseUrl = (process.env.PUBLIC_BASE_URL ?? "http://localhost:8787").replace(/\/$/, "");
  return { id, url: `${baseUrl}/api/documents/${id}`, filename };
}

export function getDocumentPath(id: string): string | undefined {
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(id)) return undefined;
  const p = path.join(DOC_DIR, `${id}.pdf`);
  return fs.existsSync(p) ? p : undefined;
}
