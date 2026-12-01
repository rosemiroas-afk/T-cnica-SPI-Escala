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
    label: 'Ferias',
    shortLabel: 'FR',
    color: '#075985',
    bgColor: '#E0F2FE',
    textColor: '#075985',
    borderColor: '#BAE6FD',
    badgeClass: 'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD] font-bold',
    description: 'Férias Regulamentares',
    isWork: false
  },
  {
    type: 'FD',
    label: 'Folga Duplada',
    shortLabel: 'FD',
    color: '#92400E',
    bgColor: '#FEF3C7',
    textColor: '#92400E',
    borderColor: '#FDE68A',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A] font-bold',
    description: 'Folga Duplada (Sábado e Domingo)',
    isWork: false
  },
  {
    type: 'FC',
    label: 'Folga Compensada',
    shortLabel: 'FC',
    color: '#374151',
    bgColor: '#E5E7EB',
    textColor: '#374151',
    borderColor: '#D1D5DB',
    badgeClass: 'bg-[#E5E7EB] text-[#374151] border-[#D1D5DB] font-bold',
    description: 'Folga Compensada',
    isWork: false
  },
  {
    type: 'FN',
    label: 'Feriado Nacional',
    shortLabel: 'FN',
    color: '#1E40AF',
    bgColor: '#DBEAFE',
    textColor: '#1E40AF',
    borderColor: '#BFDBFE',
    badgeClass: 'bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE] font-bold',
    description: 'Feriado Nacional',
    isWork: false
  },
  {
    type: 'LIC',
    label: 'Afastado',
    shortLabel: 'LIC',
    color: '#991B1B',
    bgColor: '#FEE2E2',
    textColor: '#991B1B',
    borderColor: '#FECACA',
    badgeClass: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA] font-bold',
    description: 'Afastado (Licença médica/afastamento)',
    isWork: false
  },
  {
    type: 'TB',
    label: 'Dia Trabalhado',
    shortLabel: 'TB',
    color: '#111827',
    bgColor: '#FFFFFF',
    textColor: '#111827',
    borderColor: '#E5E7EB',
    badgeClass: 'bg-[#FFFFFF] text-[#111827] border border-[#E5E7EB] font-normal dark:bg-[#1E1E1E] dark:text-neutral-100 dark:border-[#3A3A3A]',
    description: 'Dia de trabalho normal (Única que conta como dia trabalhado)',
    isWork: true
  },
  {
    type: 'A',
    label: 'Afastado',
    shortLabel: 'A',
    color: '#991B1B',
    bgColor: '#FEE2E2',
    textColor: '#991B1B',
    borderColor: '#FCA5A5',
    badgeClass: 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5] font-bold',
    description: 'Afastado',
    isWork: false
  },
  {
    type: 'LP',
    label: 'Licença',
    shortLabel: 'LP',
    color: '#4B5563',
    bgColor: '#F3F4F6',
    textColor: '#4B5563',
    borderColor: '#D1D5DB',
    badgeClass: 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB] font-bold',
    description: 'Licença',
    isWork: false
  },
  {
    type: 'FB',
    label: 'Folga Banco',
    shortLabel: 'FB',
    color: '#065F46',
    bgColor: '#D1FAE5',
    textColor: '#065F46',
    borderColor: '#A7F3D0',
    badgeClass: 'bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0] font-bold',
    description: 'Folga Banco de Horas',
    isWork: false
  },
  {
    type: 'TR',
    label: 'Treinamento',
    shortLabel: 'TR',
    color: '#9A3412',
    bgColor: '#FFEDD5',
    textColor: '#9A3412',
    borderColor: '#FED7AA',
    badgeClass: 'bg-[#FFEDD5] text-[#9A3412] border-[#FED7AA] font-bold',
    description: 'Treinamento e Capacitação',
    isWork: false
  },
  {
    type: 'FM',
    label: 'Folga Municipal',
    shortLabel: 'FM',
    color: '#1E40AF',
    bgColor: '#EFF6FF',
    textColor: '#1E40AF',
    borderColor: '#BFDBFE',
    badgeClass: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE] font-bold',
    description: 'Folga / Feriado Municipal',
    isWork: false
  },
  {
    type: 'FG',
    label: 'Folga Regular',
    shortLabel: 'FG',
    color: '#4B5563',
    bgColor: '#F3F4F6',
    textColor: '#4B5563',
    borderColor: '#D1D5DB',
    badgeClass: 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB] font-bold',
    description: 'Folga semanal regular (Sábado ou Domingo)',
    isWork: false
  },
  {
    type: 'FP',
    label: 'Folga Parcial',
    shortLabel: 'FP',
    color: '#92400E',
    bgColor: '#FEF3C7',
    textColor: '#92400E',
    borderColor: '#FCD34D',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D] font-bold',
    description: 'Folga Parcial (Médico / Consulta)',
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
  maxConsecutiveWorkDays: number; // default 6 (CLT 6x1) or 5 (5x2)
  prioritizeOffRequests: boolean; // default true
  balanceDDDCoverage: boolean; // default true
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


