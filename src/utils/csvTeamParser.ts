import Papa from 'papaparse';
import { DDDNumber } from '../types';

export interface ParsedTeamRow {
  name: string;
  funcao: string;
  login: string;
  matricula: string;
  phone: string;
  ddd: DDDNumber;
}

export interface TeamCsvParseResult {
  rows: ParsedTeamRow[];
  errors: string[];
  totalRows: number;
  detectedHeaders: string[];
}

export const REQUIRED_TEAM_CSV_COLUMNS = [
  'Nome',
  'Funcao',
  'Login',
  'Matricula',
  'Telefone com DDD'
] as const;

function normalizeHeader(value: string): string {
  const cleaned = value
    .replace(/^\uFEFF/, '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');

  // Resiliência para cabeçalhos "Função" salvos com erro de codificação (UTF-8 vs Windows-1252)
  const asciiOnly = cleaned.replace(/[^a-z0-9 ]/g, '');
  if (
    cleaned === 'funcao' ||
    asciiOnly === 'funcao' ||
    asciiOnly === 'funo' ||
    asciiOnly === 'funao' ||
    asciiOnly === 'funao' ||
    /^fun.*o$/.test(asciiOnly)
  ) {
    return 'funcao';
  }
  if (asciiOnly === 'matricula' || asciiOnly === 'matrcula' || /^matr.*cula$/.test(asciiOnly)) {
    return 'matricula';
  }
  return cleaned;
}

function normalizeLogin(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.');
}

export function extractDddAndPhone(rawPhone: string): { ddd: number; formatted: string; valid: boolean } {
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) {
    return { ddd: 0, formatted: '', valid: false };
  }

  // Strip country code 55 if provided (e.g. 5513991234567 -> 13991234567)
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }

  if (digits.length < 10 || digits.length > 11) {
    return { ddd: 0, formatted: rawPhone.trim(), valid: false };
  }

  const ddd = parseInt(digits.slice(0, 2), 10);
  if (isNaN(ddd) || ddd < 11 || ddd > 99) {
    return { ddd: 0, formatted: rawPhone.trim(), valid: false };
  }

  const localNumber = digits.slice(2);
  const formatted =
    localNumber.length === 9
      ? `(${ddd}) ${localNumber.slice(0, 5)}-${localNumber.slice(5)}`
      : `(${ddd}) ${localNumber.slice(0, 4)}-${localNumber.slice(4)}`;

  return { ddd, formatted, valid: true };
}

export function parseTeamCsv(
  rawContent: string,
  reservedLogins: Set<string> = new Set(['admin'])
): TeamCsvParseResult {
  const content = rawContent.replace(/^\uFEFF/, '').trim();
  if (!content) {
    return {
      rows: [],
      errors: ['O arquivo CSV está vazio.'],
      totalRows: 0,
      detectedHeaders: []
    };
  }

  // Detect delimiter cleanly between comma and semicolon on header line
  const firstLine = content.split(/\r?\n/)[0] || '';
  const semicolons = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  const delimiter = semicolons > commas ? ';' : ',';

  const parsed = Papa.parse<string[]>(content, {
    delimiter,
    skipEmptyLines: 'greedy'
  });

  if (parsed.errors && parsed.errors.length > 0 && parsed.data.length === 0) {
    return {
      rows: [],
      errors: [`Erro ao ler o arquivo CSV: ${parsed.errors[0].message}`],
      totalRows: 0,
      detectedHeaders: []
    };
  }

  const matrix = (parsed.data || []).map(row =>
    row.map(cell => String(cell ?? '').trim())
  );

  if (matrix.length === 0) {
    return {
      rows: [],
      errors: ['Nenhuma linha encontrada no arquivo CSV.'],
      totalRows: 0,
      detectedHeaders: []
    };
  }

  // Strip trailing completely empty header columns (common when Excel exports trailing ;)
  const rawHeader = [...matrix[0]];
  while (rawHeader.length > 0 && rawHeader[rawHeader.length - 1] === '') {
    rawHeader.pop();
  }

  const normalizedHeaders = rawHeader.map(normalizeHeader);

  const expectedNormalized = [
    { key: 'nome', label: 'Nome' },
    { key: 'funcao', label: 'Funcao' },
    { key: 'login', label: 'Login' },
    { key: 'matricula', label: 'Matricula' },
    { key: 'telefone com ddd', label: 'Telefone com DDD' }
  ];

  const colIndexMap: Record<string, number> = {};
  const missingCols: string[] = [];

  for (const exp of expectedNormalized) {
    const idx = normalizedHeaders.indexOf(exp.key);
    if (idx === -1) {
      missingCols.push(exp.label);
    } else {
      colIndexMap[exp.key] = idx;
    }
  }

  const expectedKeySet = new Set(expectedNormalized.map(e => e.key));
  const extraCols = rawHeader.filter((_h, idx) => !expectedKeySet.has(normalizedHeaders[idx]));

  const errors: string[] = [];

  if (missingCols.length > 0) {
    errors.push(
      `Colunas obrigatórias ausentes: ${missingCols.join(', ')}. O arquivo deve conter exatamente: Nome, Funcao, Login, Matricula, Telefone com DDD.`
    );
  }

  if (extraCols.length > 0) {
    errors.push(
      `Colunas inválidas ou excedentes encontradas (${extraCols.join(', ')}). O arquivo deve conter exatamente as 5 colunas: Nome, Funcao, Login, Matricula, Telefone com DDD.`
    );
  }

  if (normalizedHeaders.length !== expectedNormalized.length && missingCols.length === 0 && extraCols.length === 0) {
    errors.push('Cabeçalho possui colunas duplicadas. Use exatamente: Nome, Funcao, Login, Matricula, Telefone com DDD.');
  }

  if (errors.length > 0) {
    return {
      rows: [],
      errors,
      totalRows: Math.max(0, matrix.length - 1),
      detectedHeaders: rawHeader
    };
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length === 0) {
    return {
      rows: [],
      errors: ['O arquivo CSV possui o cabeçalho correto, mas não contém nenhum colaborador nas linhas seguintes.'],
      totalRows: 0,
      detectedHeaders: rawHeader
    };
  }

  const rows: ParsedTeamRow[] = [];
  const seenLogins = new Set<string>();
  const seenMatriculas = new Set<string>();

  dataRows.forEach((cols, idx) => {
    const lineNum = idx + 2;
    const rawName = (cols[colIndexMap['nome']] || '').trim();
    const rawFuncao = (cols[colIndexMap['funcao']] || '').trim();
    const rawLogin = (cols[colIndexMap['login']] || '').trim();
    const rawMatricula = (cols[colIndexMap['matricula']] || '').trim();
    const rawPhone = (cols[colIndexMap['telefone com ddd']] || '').trim();

    if (!rawName && !rawFuncao && !rawLogin && !rawMatricula && !rawPhone) {
      return;
    }

    if (!rawName) {
      errors.push(`Linha ${lineNum}: O campo "Nome" está vazio.`);
      return;
    }
    if (!rawFuncao) {
      errors.push(`Linha ${lineNum} (${rawName}): O campo "Funcao" está vazio.`);
      return;
    }
    if (!rawLogin) {
      errors.push(`Linha ${lineNum} (${rawName}): O campo "Login" está vazio.`);
      return;
    }
    if (!rawMatricula) {
      errors.push(`Linha ${lineNum} (${rawName}): O campo "Matricula" está vazio.`);
      return;
    }
    if (!rawPhone) {
      errors.push(`Linha ${lineNum} (${rawName}): O campo "Telefone com DDD" está vazio.`);
      return;
    }

    const cleanLogin = normalizeLogin(rawLogin);
    if (reservedLogins.has(cleanLogin)) {
      errors.push(`Linha ${lineNum} (${rawName}): O login "${rawLogin}" é reservado para ADM/Líder e não pode ser usado por um colaborador.`);
      return;
    }
    if (seenLogins.has(cleanLogin)) {
      errors.push(`Linha ${lineNum} (${rawName}): Login duplicado "${rawLogin}" no arquivo CSV.`);
      return;
    }

    const cleanMatricula = rawMatricula.trim();
    if (seenMatriculas.has(cleanMatricula.toLowerCase())) {
      errors.push(`Linha ${lineNum} (${rawName}): Matricula duplicada "${cleanMatricula}" no arquivo CSV.`);
      return;
    }

    const phoneParsed = extractDddAndPhone(rawPhone);
    if (!phoneParsed.valid) {
      errors.push(
        `Linha ${lineNum} (${rawName}): Telefone com DDD inválido ("${rawPhone}"). Informe DDD + número (ex: (13) 99123-4567).`
      );
      return;
    }

    seenLogins.add(cleanLogin);
    seenMatriculas.add(cleanMatricula.toLowerCase());

    rows.push({
      name: rawName,
      funcao: rawFuncao,
      login: cleanLogin,
      matricula: cleanMatricula,
      phone: phoneParsed.formatted,
      ddd: phoneParsed.ddd
    });
  });

  if (rows.length === 0 && errors.length === 0) {
    errors.push('Nenhum colaborador válido foi encontrado no arquivo CSV.');
  }

  return {
    rows,
    errors,
    totalRows: dataRows.length,
    detectedHeaders: rawHeader
  };
}

export function generateTeamCsvTemplate(): string {
  const header = 'Nome,Funcao,Login,Matricula,Telefone com DDD';
  const examples = [
    'Joao da Silva,Tecnico remoto,joao.silva,10001,(13) 99123-4567',
    'Maria Oliveira,Tecnico remoto,maria.oliveira,10002,(19) 99876-5432',
    'Carlos Eduardo,Supervisor,carlos.eduardo,10003,(14) 99234-5678'
  ];
  return [header, ...examples].join('\n');
}
