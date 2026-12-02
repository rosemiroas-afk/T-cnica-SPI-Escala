export type DDDNumber = 13 | 14 | 15 | 19 | number;

export type ShiftType =
  | 'FR' // Férias
  | 'FD' // Folga Duplada (Sábado e Domingo)
  | 'FC' // Folga Compensada (Segunda a Quinta)
  | 'FN' // Feriado Nacional
  | 'LIC' // Afastado
  | 'TB' // Dia Trabalhado (Trabalho Normal - Única que conta como dia trabalhado)
  | 'A' // Afastado
  | 'LP' // Licença
  | 'FB' // Folga Banco
  | 'TR' // Treinamento
  | 'FM' // Folga Municipal
  | 'FG' // Folga Regular (Sábado ou Domingo)
  | 'FP' // Folga Parcial (Médico / Consulta)
  // Backward compatibility:
  | 'T'
  | 'F'
  | 'FE'
  | 'LI'
  | 'AT';

export interface ShiftInfo {
  type: ShiftType;
  label: string;
  shortLabel: string;
  color: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  badgeClass: string;
  description: string;
  isWork: boolean;
}

export const OFFICIAL_LEGEND_ITEMS: ShiftInfo[] = [
  {
    type: 'FR',
    label: 'Férias',
    shortLabel: 'FR',
    color: '#000000',
    bgColor: '#e2efda',
    textColor: '#000000',
    borderColor: '#c5e0b4',
    badgeClass: 'bg-[#e2efda] text-[#000000] border border-[#c5e0b4] font-black',
    description: 'Férias Regulamentares',
    isWork: false
  },
  {
    type: 'FD',
    label: 'Folga Dupla / FDS',
    shortLabel: 'FD',
    color: '#000000',
    bgColor: '#fce4d6',
    textColor: '#000000',
    borderColor: '#f8cbad',
    badgeClass: 'bg-[#fce4d6] text-[#000000] border border-[#f8cbad] font-black',
    description: 'Folga Dupla / FDS (Sábado e Domingo)',
    isWork: false
  },
  {
    type: 'FC',
    label: 'Folga Compensatória',
    shortLabel: 'FC',
    color: '#000000',
    bgColor: '#d9d9d9',
    textColor: '#000000',
    borderColor: '#bfbfbf',
    badgeClass: 'bg-[#d9d9d9] text-[#000000] border border-[#bfbfbf] font-black',
    description: 'Folga Compensatória',
    isWork: false
  },
  {
    type: 'FN',
    label: 'Folga Aniversário',
    shortLabel: 'FN',
    color: '#000000',
    bgColor: '#bdd7ee',
    textColor: '#000000',
    borderColor: '#9bc2e6',
    badgeClass: 'bg-[#bdd7ee] text-[#000000] border border-[#9bc2e6] font-black',
    description: 'Folga Aniversário / Niver',
    isWork: false
  },
  {
    type: 'LIC',
    label: 'Licença',
    shortLabel: 'LIC',
    color: '#000000',
    bgColor: '#fce4d6',
    textColor: '#000000',
    borderColor: '#f4b084',
    badgeClass: 'bg-[#fce4d6] text-[#000000] border border-[#f4b084] font-black',
    description: 'Licença / Afastamento',
    isWork: false
  },
  {
    type: 'TB',
    label: 'Trabalho',
    shortLabel: 'TB',
    color: '#000000',
    bgColor: '#ffffff',
    textColor: '#000000',
    borderColor: '#cbd5e1',
    badgeClass: 'bg-[#ffffff] text-[#000000] border border-[#cbd5e1] font-black',
    description: 'Dia de trabalho normal (Única que conta como dia trabalhado)',
    isWork: true
  },
  {
    type: 'A',
    label: 'Atestado',
    shortLabel: 'A',
    color: '#000000',
    bgColor: '#f8cbcd',
    textColor: '#000000',
    borderColor: '#ea9999',
    badgeClass: 'bg-[#f8cbcd] text-[#000000] border border-[#ea9999] font-black',
    description: 'Atestado Médico / Afastamento',
    isWork: false
  },
  {
    type: 'LP',
    label: 'Licença Paternidade',
    shortLabel: 'LP',
    color: '#000000',
    bgColor: '#e2dcd2',
    textColor: '#000000',
    borderColor: '#c9bfae',
    badgeClass: 'bg-[#e2dcd2] text-[#000000] border border-[#c9bfae] font-black',
    description: 'Licença Paternidade',
    isWork: false
  },
  {
    type: 'FB',
    label: 'Folga Banco',
    shortLabel: 'FB',
    color: '#000000',
    bgColor: '#a9d08e',
    textColor: '#000000',
    borderColor: '#70ad47',
    badgeClass: 'bg-[#a9d08e] text-[#000000] border border-[#70ad47] font-black',
    description: 'Folga Banco de Horas',
    isWork: false
  },
  {
    type: 'TR',
    label: 'Treinamento',
    shortLabel: 'TR',
    color: '#000000',
    bgColor: '#f8cbcd',
    textColor: '#000000',
    borderColor: '#ea9999',
    badgeClass: 'bg-[#f8cbcd] text-[#000000] border border-[#ea9999] font-black',
    description: 'Treinamento / Transferência',
    isWork: false
  },
  {
    type: 'FM',
    label: 'Folga Maternidade',
    shortLabel: 'FM',
    color: '#000000',
    bgColor: '#bdd7ee',
    textColor: '#000000',
    borderColor: '#9bc2e6',
    badgeClass: 'bg-[#bdd7ee] text-[#000000] border border-[#9bc2e6] font-black',
    description: 'Folga Maternidade / Motivo Especial',
    isWork: false
  },
  {
    type: 'FG',
    label: 'Folga Geral (5x2)',
    shortLabel: 'FG',
    color: '#000000',
    bgColor: '#fff2cc',
    textColor: '#000000',
    borderColor: '#ffe599',
    badgeClass: 'bg-[#fff2cc] text-[#000000] border border-[#ffe599] font-black',
    description: 'Folga Geral / 5x2',
    isWork: false
  },
  {
    type: 'FP',
    label: 'Folga Prêmio',
    shortLabel: 'FP',
    color: '#000000',
    bgColor: '#d9e1f2',
    textColor: '#000000',
    borderColor: '#b4c6e7',
    badgeClass: 'bg-[#d9e1f2] text-[#000000] border border-[#b4c6e7] font-black',
    description: 'Folga Prêmio / Plantão',
    isWork: false
  }
];


export const SHIFT_TYPES: Record<string, ShiftInfo> = {
  FR: OFFICIAL_LEGEND_ITEMS[0],
  FD: OFFICIAL_LEGEND_ITEMS[1],
  FC: OFFICIAL_LEGEND_ITEMS[2],
  FN: OFFICIAL_LEGEND_ITEMS[3],
  LIC: OFFICIAL_LEGEND_ITEMS[4],
  TB: OFFICIAL_LEGEND_ITEMS[5],
  A: OFFICIAL_LEGEND_ITEMS[6],
  LP: OFFICIAL_LEGEND_ITEMS[7],
  FB: OFFICIAL_LEGEND_ITEMS[8],
  TR: OFFICIAL_LEGEND_ITEMS[9],
  FM: OFFICIAL_LEGEND_ITEMS[10],
  FG: OFFICIAL_LEGEND_ITEMS[11],
  FP: OFFICIAL_LEGEND_ITEMS[12],

  // Compatibility aliases
  T: OFFICIAL_LEGEND_ITEMS[5],
  F: OFFICIAL_LEGEND_ITEMS[11],
  FE: OFFICIAL_LEGEND_ITEMS[0],
  LI: OFFICIAL_LEGEND_ITEMS[4],
  AT: OFFICIAL_LEGEND_ITEMS[6]
};

export interface Technician {
  id: string;
  name: string;
  ddd: DDDNumber;
  active: boolean;
  shiftHours?: string; // e.g. "08:00 AS 16:20", "13:00 AS 21:20"
  phone?: string;
  notes?: string;
  customColor?: string;
  // Leader isolation & CSV team metadata
  leaderId?: string;
  leaderLogin?: string;
  funcao?: string;
  login?: string;
  matricula?: string;
}

export interface OffRequest {
  id: string;
  technicianId: string;
  date: string; // YYYY-MM-DD
  reasonCategory: 'casamento' | 'medico' | 'aniversario' | 'pessoal' | 'outro';
  notes: string[]; // N observações para o mesmo dia
  priority: 'alta' | 'media' | 'baixa';
  createdAt: string;
  status: 'pendente' | 'aprovado' | 'atendido' | 'recusado' | 'reprovado' | 'parcial' | 'conflito';
}

export interface Atestado {
  id: string;
  technicianId: string;
  technicianName: string;
  ddd: DDDNumber;
  dataAtestado: string; // YYYY-MM-DD
  mesReferencia: string; // YYYY-MM or display month
  diasAfastamento: number;
  medicoOuClinica?: string;
  cid?: string;
  observacoes?: string;
  fileName: string;
  fileType: string;
  fileData?: string; // Base64 data URI
  fileSize?: number;
  createdAt: string;
}

export interface DaySchedule {
  date: string; // YYYY-MM-DD
  shift: ShiftType;
  manualOverride?: boolean;
  notes?: string;
  isOffRequestFulfilled?: boolean;
}

export interface TechnicianSchedule {
  technicianId: string;
  days: Record<string, DaySchedule>; // date -> DaySchedule
}

export interface SchedulePeriod {
  id: string;
  name: string;
  startMonth: number; // 0-11
  startYear: number;
  durationMonths: number; // 2
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  regime?: '6x1' | '5x2';
  createdAt: string;
  updatedAt: string;
}

export interface ValidationIssue {
  id: string;
  type: 'consecutive_days' | 'missing_double_weekend' | 'excessive_offs' | 'unfulfilled_request' | 'ddd_understaffed';
  severity: 'error' | 'warning' | 'info';
  technicianId?: string;
  technicianName?: string;
  date?: string;
  ddd?: DDDNumber;
  message: string;
  suggestion?: string;
}

export interface TechnicianStats {
  technicianId: string;
  totalWorkDays: number;
  totalOffDays: number;
  doubleWeekendsCount: number;
  weekendDaysOff: number; // Total de Sábados e Domingos de folga
  maxConsecutiveWorkDays: number;
  inversionsCount: number;
  requestsFulfilled: number;
  requestsTotal: number;
}

export interface DDDStats {
  ddd: DDDNumber;
  technicianCount: number;
  avgDailyCoverage: number;
  minDailyCoverage: number;
  criticalDays: string[]; // dates with too few technicians
}

export interface GeneratorOptions {
  regime?: '6x1' | '5x2'; // default '6x1'
  ensureDoubleWeekend: boolean; // default true
  targetDoubleWeekendsPerTech: number; // default 1 or 2
  targetInversionsPerTech: number; // default 2
  maxConsecutiveWorkDays: number; // default <= 5 dias seguidos
  prioritizeOffRequests: boolean; // default true
  balanceDDDCoverage: boolean; // default true
  weekendSplitRatio?: '60_40' | '70_30'; // Divisão Sábado / Domingo nos finais de semana (padrão 60/40)
  randomSeed?: number;

  // Regras específicas da Nova Escala 5x2 SPI
  teamWeekendPercent5x2?: number; // % da equipe que irá folgar nos finais de semana (ex: 47% = 9 de 19)
  consecutiveWeekendsCount5x2?: number; // Quantos finais de semana seguidos serão as folgas (ex: 2 semanas consecutivas)
  midweekSplitRule5x2?: 'ter_qui_qua_sex' | 'seg_ter_qui_sex'; // Distribuição no meio da semana
  midweekGroupBCount5x2?: number; // Colaboradores Ter/Qui (ex: 5)
  midweekGroupCCount5x2?: number; // Colaboradores Qua/Sex (ex: 5)
  monthType5x2?: 'tipo_1' | 'tipo_2' | 'auto'; // Revezamento Dinâmico Bimestral do 4º FDS (Tipo 1 ímpar vs Tipo 2 par)
  cycleMonth5x2?: 'mes_1' | 'mes_2' | 'transicao_fev' | 'auto'; // Padrão Mestre Exato 2 Meses Corridos (Mês 1, Mês 2, Transição Fev)
  generateNextMonthPreview?: boolean; // Também gerar/atualizar o mês seguinte na matriz
}

export type UserRole = 'admin' | 'leader' | 'technician';

export interface AppUser {
  id: string; // 'admin', 'leader__<login>', or technicianId
  name: string;
  login?: string;
  role: UserRole;
  pin: string; // default '1234' for technicians, ADM-defined for leaders
  defaultPin?: string;
  primeiro_acesso?: boolean;
  isFirstLogin?: boolean;
  technicianId?: string;
  leaderId?: string;
  hasImportedTeam?: boolean;
  active?: boolean;
  ddd?: DDDNumber;
  funcao?: string;
  matricula?: string;
  phone?: string;
  createdAt?: string;
}

export interface BancoHorasRecord {
  id?: string;
  matricula: string;
  nome_colaborador: string;
  cargo?: string;
  status: string; // 'CRÉDITO' | 'DÉBITO' | 'COMPENSADO' | 'PENDENTE' etc.
  descricao?: string;
  data_realizacao?: string; // YYYY-MM-DD
  data_vencimento?: string; // YYYY-MM-DD
  saldo_a_compensar: string; // e.g. "08:00", "+02:30", "-01:15"
  saldo_compensar?: string; // Coluna nativa no Supabase
  a_vencer_em_dias: number;
  created_at?: string;
  updated_at?: string;
}


