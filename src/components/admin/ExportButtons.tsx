"use client";

function escapeCell(value: string | number) {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Downloads the rows as a CSV file, or opens the browser print dialog (Save as PDF). */
export default function ExportButtons({ filename, rows }: { filename: string; rows: (string | number)[][] }) {
  function downloadCsv() {
    const body = rows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
    const blob = new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  const button = "border border-[#B99A68]/40 px-3 py-2 text-[10px] uppercase tracking-[0.18em] text-[#E7C990] transition hover:border-[#E7C990]";
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={downloadCsv} className={button}>Export CSV</button>
      <button type="button" onClick={() => window.print()} className={button}>Print / Save PDF</button>
    </div>
  );
}
