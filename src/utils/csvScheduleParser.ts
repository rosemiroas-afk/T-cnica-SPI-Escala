import * as XLSX from 'xlsx';
import { ShiftType } from '../types';

export interface ParsedScheduleRow {
  date: string; // YYYY-MM-DD
  name: string;
  ddd?: number;
  shiftHours?: string;
  status: ShiftType;
}

export interface ParseResult {
  rows: ParsedScheduleRow[];
  totalLines: number;
  validRowsCount: number;
  uniqueNames: string[];
  errors: string[];
}

const MONTH_ABBR_MAP: Record<string, number> = {
  jan: 1,
  fev: 2,
  feb: 2,
  mar: 3,
  abr: 4,
  apr: 4,
  mai: 5,
  may: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  aug: 8,
  set: 9,
  sep: 9,
  out: 10,
  oct: 10,
  nov: 11,
  dez: 12,
  dec: 12
};

export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove diacritics
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseDateToIso(raw: string, referenceDates: string[] = []): string | null {
  if (!raw) return null;
  let clean = String(raw).trim().replace(/^["']|["']$/g, '');
  // Strip optional weekday suffix like "01/12 (Ter)"
  clean = clean.replace(/\s*\([^)]*\)\s*$/, '').trim();

  // Format: YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(clean)) {
    const [y, m, d] = clean.split('-');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Format: DD/MM/YYYY or DD-MM-YYYY
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(clean)) {
    const parts = clean.split(/[/-]/);
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }

  // Format: DD/MM/YY or DD-MM-YY
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2}$/.test(clean)) {
    const parts = clean.split(/[/-]/);
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    const year = `20${parts[2]}`;
    return `${year}-${month}-${day}`;
  }

  // Resolve month/day against referenceDates (for formats without full year like "01/dez" or "01/12")
  const resolveYearForMonthDay = (monthNum: number, dayNum: number): string | null => {
    if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return null;
    const mm = String(monthNum).padStart(2, '0');
    const dd = String(dayNum).padStart(2, '0');
    const suffix = `-${mm}-${dd}`;
    const exactMatch = referenceDates.find(d => d.endsWith(suffix));
    if (exactMatch) return exactMatch;

    const sortedRef = [...referenceDates].sort();
    if (sortedRef.length > 0) {
      const firstYear = Number(sortedRef[0].slice(0, 4));
      const firstMonth = Number(sortedRef[0].slice(5, 7));
      const lastYear = Number(sortedRef[sortedRef.length - 1].slice(0, 4));
      if (firstYear !== lastYear) {
        return monthNum >= firstMonth ? `${firstYear}-${mm}-${dd}` : `${lastYear}-${mm}-${dd}`;
      }
      if (firstMonth >= 10 && monthNum <= 3) {
        return `${firstYear + 1}-${mm}-${dd}`;
      }
      return `${firstYear}-${mm}-${dd}`;
    }

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    if (curMonth >= 10 && monthNum <= 3) {
      return `${curYear + 1}-${mm}-${dd}`;
    }
    return `${curYear}-${mm}-${dd}`;
  };

  // Format: DD/mmm or DD-mmm (e.g. "01/dez", "15/jan", "01-dez-2026", "01/dez/26")
  const ptAbbrMatch = clean.match(/^(\d{1,2})[/.\-\s]([a-zA-ZçÇ]{3,})(?:[/.\-\s](\d{2,4}))?$/);
  if (ptAbbrMatch) {
    const dayNum = parseInt(ptAbbrMatch[1], 10);
    const monAbbr = ptAbbrMatch[2]
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .slice(0, 3);
    const monthNum = MONTH_ABBR_MAP[monAbbr];
    if (monthNum) {
      if (ptAbbrMatch[3]) {
        const yRaw = ptAbbrMatch[3];
        const yFull = yRaw.length === 2 ? `20${yRaw}` : yRaw;
        return `${yFull}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      }
      return resolveYearForMonthDay(monthNum, dayNum);
    }
  }

  // Format: mmm/DD or mmm-DD (e.g. "dez/01" or "dec-01")
  const revAbbrMatch = clean.match(/^([a-zA-ZçÇ]{3,})[/.\-\s](\d{1,2})(?:[/.\-\s](\d{2,4}))?$/);
  if (revAbbrMatch) {
    const monAbbr = revAbbrMatch[1]
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .slice(0, 3);
    const dayNum = parseInt(revAbbrMatch[2], 10);
    const monthNum = MONTH_ABBR_MAP[monAbbr];
    if (monthNum) {
      if (revAbbrMatch[3]) {
        const yRaw = revAbbrMatch[3];
        const yFull = yRaw.length === 2 ? `20${yRaw}` : yRaw;
        return `${yFull}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      }
      return resolveYearForMonthDay(monthNum, dayNum);
    }
  }

  // Format: DD/MM (without year)
  const dmMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (dmMatch) {
    const dayNum = parseInt(dmMatch[1], 10);
    const monthNum = parseInt(dmMatch[2], 10);
    return resolveYearForMonthDay(monthNum, dayNum);
  }

  return null;
}

export function normalizeShiftCode(raw: string): ShiftType {
  const clean = raw.trim().toUpperCase().replace(/^["']|["']$/g, '');
  if (clean === 'T') return 'TB';
  if (clean === 'F') return 'FG';
  if (clean === 'FE') return 'FR';
  if (clean === 'LI') return 'LIC';
  if (clean === 'AT') return 'A';

  const validCodes: ShiftType[] = ['TB', 'FG', 'FD', 'FR', 'FN', 'FB', 'FC', 'LIC', 'A', 'LP', 'TR', 'FM', 'FP'];
  if (validCodes.includes(clean as ShiftType)) {
    return clean as ShiftType;
  }

  return clean ? (clean as ShiftType) : 'TB';
}

function detectDelimiter(lines: string[]): string {
  let semicolonCount = 0;
  let commaCount = 0;
  let tabCount = 0;

  for (const line of lines.slice(0, 15)) {
    semicolonCount += (line.match(/;/g) || []).length;
    commaCount += (line.match(/,/g) || []).length;
    tabCount += (line.match(/\t/g) || []).length;
  }

  if (tabCount > semicolonCount && tabCount > commaCount) return '\t';
  if (semicolonCount >= commaCount && semicolonCount > 0) return ';';
  return ',';
}

function parseCsvLine(line: string, delimiter: string): string[] {
  if (!line.includes('"')) {
    return line.split(delimiter).map(s => s.trim());
  }

  const result: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  result.push(cur.trim());
  return result;
}

const SKIP_SUMMARY_NAMES = new Set([
  'ATUANTES DIA',
  'TOTAL FOLGANDO NO DIA',
  'NOME',
  'COLABORADOR',
  'TECNICO'
]);

function parseMatrixGrid(grid: string[][], referenceDates: string[] = []): ParseResult | null {
  if (grid.length < 2) return null;

  let headerRowIdx = -1;
  let dateColumns: { colIdx: number; isoDate: string }[] = [];
  let nomeColIdx = 0;
  let dddColIdx = -1;
  let escalaColIdx = -1;

  for (let r = 0; r < Math.min(grid.length, 10); r++) {
    const row = grid[r].map(c => String(c ?? '').trim());
    const foundDates: { colIdx: number; isoDate: string }[] = [];
    let candNomeIdx = -1;
    let candDddIdx = -1;
    let candEscalaIdx = -1;

    row.forEach((cell, idx) => {
      const upper = cell
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
      if (upper === 'NOME' || upper === 'COLABORADOR' || upper === 'TECNICO') {
        candNomeIdx = idx;
      } else if (upper === 'DDD' || upper === 'REGIAO') {
        candDddIdx = idx;
      } else if (upper === 'ESCALA' || upper === 'HORARIO' || upper === 'TURNO') {
        candEscalaIdx = idx;
      } else {
        const iso = parseDateToIso(cell, referenceDates);
        if (iso) {
          foundDates.push({ colIdx: idx, isoDate: iso });
        }
      }
    });

    if (foundDates.length >= 2 && (candNomeIdx !== -1 || foundDates.length >= 5)) {
      headerRowIdx = r;
      dateColumns = foundDates;
      nomeColIdx = candNomeIdx !== -1 ? candNomeIdx : 0;
      dddColIdx = candDddIdx;
      escalaColIdx = candEscalaIdx;
      break;
    }
  }

  if (headerRowIdx === -1 || dateColumns.length === 0) {
    return null;
  }

  const rows: ParsedScheduleRow[] = [];
  const errors: string[] = [];
  const uniqueNamesSet = new Set<string>();
  let processedTechLines = 0;

  for (let r = headerRowIdx + 1; r < grid.length; r++) {
    const cols = grid[r];
    if (!cols || cols.length === 0) continue;

    const rawNome = String(cols[nomeColIdx] ?? '').trim().replace(/^["']|["']$/g, '');
    if (!rawNome) continue;

    const normNomeCheck = normalizeName(rawNome);
    if (!normNomeCheck || SKIP_SUMMARY_NAMES.has(normNomeCheck)) continue;

    processedTechLines++;

    let parsedDdd: number | undefined;
    if (dddColIdx !== -1 && cols[dddColIdx] !== undefined) {
      const dddDigits = String(cols[dddColIdx]).replace(/\D/g, '');
      if (dddDigits) {
        const d = parseInt(dddDigits, 10);
        if (!isNaN(d)) parsedDdd = d;
      }
    }

    const rawEscala = escalaColIdx !== -1 && cols[escalaColIdx] !== undefined
      ? String(cols[escalaColIdx]).trim().replace(/^["']|["']$/g, '')
      : undefined;

    for (const { colIdx, isoDate } of dateColumns) {
      const rawCell = String(cols[colIdx] ?? '').trim();
      if (!rawCell) continue;
      const cleanStatus = normalizeShiftCode(rawCell);

      rows.push({
        date: isoDate,
        name: rawNome,
        ddd: parsedDdd,
        shiftHours: rawEscala || undefined,
        status: cleanStatus
      });
    }

    uniqueNamesSet.add(rawNome);
  }

  return {
    rows,
    totalLines: processedTechLines,
    validRowsCount: rows.length,
    uniqueNames: Array.from(uniqueNamesSet),
    errors
  };
}

/**
 * Parses either:
 * 1. Matrix spreadsheet (NOME | DDD | ESCALA | 01/dez | 02/dez | ...)
 * 2. Legacy long CSV/text schedule (Data, Nome, DDD, Escala, Status)
 */
export function parseScheduleLongCsv(content: string, referenceDates: string[] = []): ParseResult {
  const cleanContent = content.charCodeAt(0) === 0xFEFF ? content.slice(1) : content;
  const rawLines = cleanContent.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  if (rawLines.length === 0) {
    return {
      rows: [],
      totalLines: 0,
      validRowsCount: 0,
      uniqueNames: [],
      errors: ['O arquivo selecionado está vazio.']
    };
  }

  const delimiter = detectDelimiter(rawLines);
  const grid = rawLines.map(line => parseCsvLine(line, delimiter));

  // Try matrix format first (NOME | DDD | ESCALA | 01/dez | ...)
  const matrixResult = parseMatrixGrid(grid, referenceDates);
  if (matrixResult && matrixResult.validRowsCount > 0) {
    return matrixResult;
  }

  // Fallback to legacy long format (Data, Nome, DDD, Escala, Status)
  const rows: ParsedScheduleRow[] = [];
  const errors: string[] = [];
  const uniqueNamesSet = new Set<string>();

  let dataColIdx = 0;
  let nomeColIdx = 1;
  let dddColIdx = 2;
  let escalaColIdx = 3;
  let statusColIdx = 4;

  let startIndex = 0;
  const firstLineCols = grid[0].map(c => c.toLowerCase());

  const isHeader = firstLineCols.some(c =>
    c.includes('data') ||
    c.includes('nome') ||
    c.includes('status') ||
    c.includes('colaborador') ||
    c.includes('escala')
  );

  if (isHeader) {
    startIndex = 1;
    firstLineCols.forEach((col, idx) => {
      if (col.includes('data') || col.includes('date')) dataColIdx = idx;
      else if (col.includes('nome') || col.includes('tecnico') || col.includes('colaborador')) nomeColIdx = idx;
      else if (col.includes('ddd') || col.includes('regiao')) dddColIdx = idx;
      else if (col.includes('escala') || col.includes('horario') || col.includes('turno')) {
        if (!col.includes('status')) escalaColIdx = idx;
      }
      if (col.includes('status') || col.includes('legenda')) statusColIdx = idx;
    });
  }

  for (let i = startIndex; i < grid.length; i++) {
    const cols = grid[i];
    if (cols.length < 2) continue;

    let rawDate = cols[dataColIdx] ?? '';
    let rawNome = cols[nomeColIdx] ?? '';
    let rawDdd = cols[dddColIdx] ?? '';
    let rawEscala = cols[escalaColIdx] ?? '';
    let rawStatus = cols[statusColIdx] ?? '';

    if (!parseDateToIso(rawDate, referenceDates)) {
      const foundDateIdx = cols.findIndex(c => parseDateToIso(c, referenceDates) !== null);
      if (foundDateIdx !== -1) {
        rawDate = cols[foundDateIdx];
        const remaining = cols.filter((_, idx) => idx !== foundDateIdx);
        if (remaining.length >= 1) rawNome = remaining[0];
        if (remaining.length >= 2) {
          rawStatus = remaining[remaining.length - 1];
        }
      }
    }

    const isoDate = parseDateToIso(rawDate, referenceDates);
    if (!isoDate) {
      errors.push(`Linha ${i + 1}: Data inválida "${rawDate}"`);
      continue;
    }

    const cleanNome = rawNome.trim().replace(/^["']|["']$/g, '');
    if (!cleanNome) {
      errors.push(`Linha ${i + 1}: Nome do colaborador não informado`);
      continue;
    }

    const cleanStatus = normalizeShiftCode(rawStatus);

    let parsedDdd: number | undefined;
    const dddDigits = rawDdd.replace(/\D/g, '');
    if (dddDigits) {
      const d = parseInt(dddDigits, 10);
      if (!isNaN(d)) parsedDdd = d;
    }

    const cleanEscala = rawEscala ? rawEscala.trim().replace(/^["']|["']$/g, '') : undefined;

    rows.push({
      date: isoDate,
      name: cleanNome,
      ddd: parsedDdd,
      shiftHours: cleanEscala,
      status: cleanStatus
    });

    uniqueNamesSet.add(cleanNome);
  }

  return {
    rows,
    totalLines: grid.length - startIndex,
    validRowsCount: rows.length,
    uniqueNames: Array.from(uniqueNamesSet),
    errors
  };
}

/**
 * Parses an uploaded Excel (.xlsx / .xls) or CSV/TSV/TXT File into schedule rows.
 */
export async function parseScheduleFile(file: File, referenceDates: string[] = []): Promise<ParseResult> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return {
        rows: [],
        totalLines: 0,
        validRowsCount: 0,
        uniqueNames: [],
        errors: ['A planilha Excel não possui abas válidas.']
      };
    }

    const sheet = workbook.Sheets[firstSheetName];
    const aoa = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, raw: false, defval: '' });
    const grid = aoa.map(row =>
      Array.isArray(row) ? row.map(cell => String(cell ?? '').trim()) : []
    );

    const matrixResult = parseMatrixGrid(grid, referenceDates);
    if (matrixResult) {
      return matrixResult;
    }

    // Fallback: convert sheet to CSV and run long parser
    const csvText = XLSX.utils.sheet_to_csv(sheet, { FS: ';' });
    return parseScheduleLongCsv(csvText, referenceDates);
  }

  const text = await file.text();
  return parseScheduleLongCsv(text, referenceDates);
}
