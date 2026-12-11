"use client";

import { useMemo, useState } from "react";
import readExcelFile, { type Sheet } from "read-excel-file/browser";
import { vnd } from "@/lib/format";
import { FormMessage, useMutation } from "./Fields";

type PreviewRow = {
  row: number;
  identifier: string;
  sku: string;
  status: "matched" | "unchanged" | "duplicate" | "unmatched" | "invalid" | "ambiguous";
  message: string;
  modelId?: number;
  name?: string;
  currentPrice?: number | null;
  price?: number;
};
type Preview = {
  rows: PreviewRow[];
  summary: { matched: number; unchanged: number; duplicate: number; unmatched: number; invalid: number };
};
type ImportRow = { row: number; identifier: unknown; matchBy: "sku" | "auto"; price: unknown };

const statusLabels: Record<PreviewRow["status"], string> = {
  matched: "Sẽ cập nhật",
  unchanged: "Không đổi",
  duplicate: "SKU trùng",
  unmatched: "Không khớp",
  invalid: "Dữ liệu lỗi",
  ambiguous: "SKU không duy nhất",
};

function headerName(value: unknown) {
  return String(value ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function defaultColumn(headers: unknown[], kind: "sku" | "price") {
  const index = headers.findIndex(value => {
    const header = headerName(value);
    return kind === "sku"
      ? header === "sku" || header.includes("ma sku") || header.includes("ma mau")
      : header === "price" || header.includes("gia ban") || header === "gia";
  });
  return index < 0 ? "" : String(index);
}

function pairPricePerPiece(value: unknown) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, "");
  const match = normalized.match(/^(\d+(?:[.,]\d+)?)k\/(?:1)?cap$/);
  if (!match) return undefined;
  const price = Number(match[1].replace(",", ".")) * 1000 / 2;
  return Number.isFinite(price) && price <= 2147483647 && Number.isInteger(price * 2) ? price : undefined;
}

function normalized(value: unknown) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim().toLocaleUpperCase("en-US");
}

function priceTargets(header: unknown, models: { sku: string; name: string }[]) {
  let identifier = String(header ?? "").trim().replace(/\s*\(CỘT NÀY\)\s*$/i, "").trim();
  identifier = identifier.replace(/^MẪU MỚI\s*\((.+)\)$/i, "$1").trim();
  const openings = (identifier.match(/\(/g) ?? []).length;
  const closings = (identifier.match(/\)/g) ?? []).length;
  if (openings === closings + 1 && /\((?:cũ|mới)$/i.test(identifier)) identifier += ")";

  const key = normalized(identifier);
  const exact = models.filter(model => normalized(model.sku) === key || normalized(model.name) === key);
  if (exact.length) return exact;

  // A single source column can cover stock split into separate old/new SKUs.
  const base = models.filter(model => {
    const sku = normalized(model.sku).replace(/\s+\((?:CU|MOI)\)$/, "");
    const name = normalized(model.name).replace(/\s+\((?:CU|MOI)\)$/, "");
    return sku === key || name === key;
  });
  return base.length ? base : [{ sku: identifier, name: identifier }];
}

function pairPriceRows(sheet: Sheet, models: { sku: string; name: string }[]): ImportRow[] {
  const headers = sheet.data[0] ?? [];
  const rows: ImportRow[] = [];
  for (let column = 1; column < headers.length; column++) {
    for (let index = 1; index < sheet.data.length; index++) {
      const price = pairPricePerPiece(sheet.data[index][column]);
      if (price !== undefined) {
        for (const target of priceTargets(headers[column], models)) rows.push({
          row: index + 1,
          identifier: target.sku,
          matchBy: "sku",
          price,
        });
      }
    }
  }
  return rows;
}

export function PriceImportForm({ models }: { models: { sku: string; name: string }[] }) {
  const mutation = useMutation();
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [skuColumn, setSkuColumn] = useState("");
  const [priceColumn, setPriceColumn] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [applied, setApplied] = useState(false);

  const sheet = sheets[sheetIndex];
  const headers = sheet?.data[0] ?? [];
  const pairRows = useMemo(() => sheet ? pairPriceRows(sheet, models) : [], [sheet, models]);
  const columns = headers.map((header, index) => ({
    index: String(index),
    label: String(header ?? "").trim() || `Cột ${index + 1}`,
  }));
  const validRows = preview?.rows.filter(row => row.status === "matched") ?? [];

  async function loadFile(file?: File) {
    setPreview(null);
    setApplied(false);
    setFileError("");
    setSheets([]);
    if (!file) return;
    if (!/\.(xlsx|csv)$/i.test(file.name)) {
      setFileError("Chỉ hỗ trợ tệp Excel .xlsx hoặc CSV.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFileError("Tệp vượt quá giới hạn 10 MB.");
      return;
    }
    try {
      const workbook = await readExcelFile(file);
      if (!workbook.length || !workbook.some(item => item.data.length)) {
        setFileError("Tệp không có trang tính chứa dữ liệu.");
        return;
      }
      setFileName(file.name);
      setSheets(workbook);
      setSheetIndex(0);
      const firstHeaders = workbook[0].data[0] ?? [];
      setSkuColumn(defaultColumn(firstHeaders, "sku"));
      setPriceColumn(defaultColumn(firstHeaders, "price"));
    } catch (error) {
      setFileError(error instanceof Error ? `Không đọc được tệp: ${error.message}` : "Không đọc được tệp.");
    }
  }

  function changeSheet(index: number) {
    setSheetIndex(index);
    setPreview(null);
    const nextHeaders = sheets[index]?.data[0] ?? [];
    setSkuColumn(defaultColumn(nextHeaders, "sku"));
    setPriceColumn(defaultColumn(nextHeaders, "price"));
  }

  async function showPreview() {
    if (!sheet || (!pairRows.length && (skuColumn === "" || priceColumn === ""))) {
      setFileError("Chọn đúng cột SKU và cột giá trước khi xem trước.");
      return;
    }
    const rows: ImportRow[] = pairRows.length ? pairRows : sheet.data.slice(1).map((row, index) => ({
      row: index + 2,
      identifier: row[Number(skuColumn)],
      matchBy: "sku",
      price: row[Number(priceColumn)],
    }));
    if (rows.length > 500) {
      setFileError("Mỗi lần nhập tối đa 500 dòng dữ liệu.");
      return;
    }
    setFileError("");
    const result = await mutation.save<Preview>("/stock/prices/preview", { rows });
    if (result) {
      setPreview(result);
      setApplied(false);
    }
  }

  async function applyPrices() {
    const result = await mutation.save<{ updated: number }>("/stock/prices", {
      updates: validRows.map(row => ({
        modelId: row.modelId,
        sku: row.sku,
        expectedPrice: row.currentPrice,
        price: row.price,
      })),
    });
    if (result) {
      setApplied(true);
      mutation.setSuccess(`Đã cập nhật ${result.updated} giá bán.`);
    }
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h2 className="section-title">Tải bảng giá</h2>
        <p className="muted">Tệp cần có một dòng tiêu đề và hai cột chứa SKU, giá bán theo chiếc. Có thể chọn trang tính và cột bên dưới.</p>
        <label className="field">
          <span>Tệp Excel hoặc CSV</span>
          <input type="file" accept=".xlsx,.csv" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void loadFile(file);
          }} />
        </label>
        {fileName && <p className="muted">Đã chọn: {fileName}</p>}
        {sheets.length > 0 && <>
          {sheets.length > 1 && <label className="field">
            <span>Trang tính</span>
            <select value={sheetIndex} onChange={event => void changeSheet(Number(event.target.value))}>
              {sheets.map((item, index) => <option value={index} key={`${item.sheet}:${index}`}>{item.sheet}</option>)}
            </select>
          </label>}
          {pairRows.length ? <p className="notice">
            Nhận diện {pairRows.length} giá theo cặp trong trang tính này. Giá nhập sẽ được chia đôi để lưu theo chiếc.
          </p> : <div className="form-grid">
              <label className="field"><span>Cột SKU</span>
                <select value={skuColumn} onChange={event => { setSkuColumn(event.target.value); setPreview(null); }} required>
                  <option value="">Chọn cột</option>
                  {columns.map(column => <option key={column.index} value={column.index}>{column.label}</option>)}
                </select>
              </label>
              <label className="field"><span>Cột giá bán</span>
                <select value={priceColumn} onChange={event => { setPriceColumn(event.target.value); setPreview(null); }} required>
                  <option value="">Chọn cột</option>
                  {columns.map(column => <option key={column.index} value={column.index}>{column.label}</option>)}
                </select>
              </label>
            </div>}
          <button type="button" className="btn self-start" disabled={mutation.pending} onClick={() => void showPreview()}>
            {mutation.pending ? "Đang kiểm tra…" : "Xem trước giá"}
          </button>
        </>}
        <FormMessage error={fileError || mutation.error} success="" />
      </section>

      {preview && <section className="card stack">
        <h2 className="section-title">Đối chiếu trước khi cập nhật</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="badge bg-mint text-brand">{preview.summary.matched} sẽ cập nhật</span>
          <span className="badge bg-paper">{preview.summary.unchanged} không đổi</span>
          <span className="badge bg-amber text-amberInk">{preview.summary.duplicate} SKU trùng</span>
          <span className="badge bg-amber text-amberInk">{preview.summary.unmatched} không khớp</span>
          <span className="badge bg-red-100 text-red-800">{preview.summary.invalid} dòng lỗi</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead><tr className="border-b border-ink/10">
              <th className="p-2">Dòng</th><th className="p-2">SKU</th><th className="p-2">Mẫu</th>
              <th className="p-2">Giá hiện tại</th><th className="p-2">Giá mới</th><th className="p-2">Đối chiếu</th>
            </tr></thead>
            <tbody>{preview.rows.map(row => <tr key={`${row.row}:${row.sku}`} className="border-b border-ink/5">
              <td className="p-2 tabular-nums">{row.row}</td>
              <td className="p-2 font-medium">{row.identifier || "—"}</td>
              <td className="p-2">{row.name ?? "—"}</td>
              <td className="p-2">{row.currentPrice == null ? "Chưa có giá" : vnd(row.currentPrice)}</td>
              <td className="p-2">{row.price === undefined ? "—" : vnd(row.price)}</td>
              <td className="p-2"><span className="font-semibold">{statusLabels[row.status]}</span>
                {row.message && <span className="muted block">{row.message}</span>}
              </td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="muted">Chỉ các SKU khớp duy nhất và có giá hợp lệ mới được cập nhật. SKU trùng, không khớp hoặc lỗi sẽ bị bỏ qua.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn" disabled={!validRows.length || mutation.pending || applied}
            onClick={() => void applyPrices()}>
            {mutation.pending ? "Đang lưu…" : `Xác nhận cập nhật ${validRows.length} giá`}
          </button>
          {applied && <p className="muted">Có thể tải lại trang để nhập tệp khác.</p>}
        </div>
        <FormMessage error={mutation.error} success={mutation.success} />
      </section>}
    </div>
  );
}
