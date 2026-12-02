import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Technician, TechnicianSchedule, ShiftType, SHIFT_TYPES, OFFICIAL_LEGEND_ITEMS, OffRequest, SchedulePeriod } from '../types';
import { formatDisplayDate, parseDateKey, isSaturday, isSunday, MONTHS_PT, getCurrentAndNextMonthWindow } from '../utils/dateUtils';
import { AuditResult, isOffShift, isWorkingShift, validateSchedule } from '../utils/validator';
import { getDddInfo } from '../data/defaultTechnicians';
import { Filter, Search, AlertTriangle, Star, Trash2, Check, FileSpreadsheet, X, HelpCircle, Upload, Eye, Calendar, ChevronLeft, ChevronRight, Sparkles, Palmtree } from 'lucide-react';

interface RosterTableProps {
  technicians: Technician[];
  schedules: Record<string, TechnicianSchedule>;
  dates: string[];
  period: SchedulePeriod;
  auditResult: AuditResult;
  offRequests: OffRequest[];
  onUpdateShift: (techId: string, date: string, shift: ShiftType, notes?: string) => void;
  onApplyVacation?: (techId: string, startDate: string, endDate: string) => void;
  onOpenRequests: (techId?: string) => void;
  onClearSchedule?: () => void;
  onSave?: () => void;
  onUploadScheduleFile?: (file: File) => void;
  onOpenGenerator?: () => void;
  readOnly?: boolean;
  linkedSupervisorMap?: Record<string, { id: string; name: string; funcao?: string }>;
  onSelectSupervisorFromRow?: (supervisorId: string) => void;
  leaderNameByTechId?: Record<string, string>;
}

interface ActiveCellPicker {
  techId: string;
  techName: string;
  date: string;
  currentShift: ShiftType;
}

export const RosterTable: React.FC<RosterTableProps> = ({
  technicians,
  schedules,
  dates,
  period,
  auditResult,
  offRequests,
  onUpdateShift,
  onApplyVacation,
  onOpenRequests,
  onClearSchedule,
  onSave,
  onUploadScheduleFile,
  onOpenGenerator,
  readOnly = false,
  linkedSupervisorMap,
  onSelectSupervisorFromRow,
  leaderNameByTechId
}) => {
  const [selectedDDD, setSelectedDDD] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activePicker, setActivePicker] = useState<ActiveCellPicker | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Quick Férias (FR) assignment bar state
  const activeRosterTechs = useMemo(
    () =>
      technicians
        .filter(t => t.active !== false)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [technicians]
  );
  const [vacationTechId, setVacationTechId] = useState<string>('');
  const [vacationStartDate, setVacationStartDate] = useState<string>('');
  const [vacationEndDate, setVacationEndDate] = useState<string>('');
  const [vacationError, setVacationError] = useState<string | null>(null);

  useEffect(() => {
    if (activeRosterTechs.length === 0) {
      setVacationTechId('');
    } else if (!vacationTechId || !activeRosterTechs.some(t => t.id === vacationTechId)) {
      setVacationTechId(activeRosterTechs[0].id);
    }
  }, [activeRosterTechs, vacationTechId]);

  const vacationDayCount = useMemo(() => {
    if (!vacationStartDate || !vacationEndDate || vacationEndDate < vacationStartDate) return 0;
    const start = parseDateKey(vacationStartDate);
    const end = parseDateKey(vacationEndDate);
    return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  }, [vacationStartDate, vacationEndDate]);

  const handleSaveVacation = () => {
    setVacationError(null);
    if (!vacationTechId) {
      setVacationError('Selecione um colaborador da matriz.');
      return;
    }
    if (!vacationStartDate || !vacationEndDate) {
      setVacationError('Informe as datas de Saída e Retorno.');
      return;
    }
    if (vacationEndDate < vacationStartDate) {
      setVacationError('A data de Retorno não pode ser anterior à Saída.');
      return;
    }
    onApplyVacation?.(vacationTechId, vacationStartDate, vacationEndDate);
    setVacationStartDate('');
    setVacationEndDate('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onUploadScheduleFile) {
      onUploadScheduleFile(file);
    }
    if (e.target) {
      e.target.value = '';
    }
  };

  // Close picker on outside click or escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePicker(null);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setActivePicker(null);
      }
    };
    if (activePicker) {
      document.addEventListener('keydown', handleKeyDown);
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [activePicker]);

  // Dynamic active DDDs from team
  const activeDdds = useMemo(
    () => Array.from(new Set(technicians.filter(t => t.active !== false).map(t => t.ddd))).sort((a, b) => a - b),
    [technicians]
  );

  // Filter technicians
  const filteredTechs = technicians.filter(tech => {
    if (tech.active === false) return false;
    if (selectedDDD !== 'all' && tech.ddd !== Number(selectedDDD)) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      return tech.name.toLowerCase().includes(q) || String(tech.ddd).includes(q);
    }
    return true;
  });

  const { currentMonthKey: windowCurrentMonthKey, nextMonthKey: windowNextMonthKey, allowedMonthSet } = useMemo(
    () => getCurrentAndNextMonthWindow(),
    []
  );

  // Available months extracted from dates: apenas mês atual e próximo mês
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const d of dates) {
      if (d && d.length >= 7) {
        const mKey = d.slice(0, 7);
        if (allowedMonthSet.has(mKey)) {
          set.add(mKey);
        }
      }
    }
    return Array.from(set).sort();
  }, [dates, allowedMonthSet]);

  // Selected Month Filter: 'all' (Mês Atual + Próximo) or 'YYYY-MM'
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  // Keep selectedMonth synchronized if availableMonths change or if a non-allowed month was selected
  useEffect(() => {
    if (selectedMonth !== 'all' && (!availableMonths.includes(selectedMonth) || !allowedMonthSet.has(selectedMonth))) {
      setSelectedMonth('all');
    }
  }, [availableMonths, selectedMonth, allowedMonthSet]);

  // Filtered dates based on selectedMonth
  const displayDates = useMemo(() => {
    if (selectedMonth === 'all') return dates;
    return dates.filter(d => d.startsWith(selectedMonth));
  }, [dates, selectedMonth]);

  // If switching teams/supervisors leaves the selected month empty while another month has data, reset to 'all'
  useEffect(() => {
    if (selectedMonth === 'all' || filteredTechs.length === 0) return;
    const hasShiftInDisplay = filteredTechs.some(t =>
      displayDates.some(d => Boolean(schedules[t.id]?.days[d]?.shift))
    );
    if (!hasShiftInDisplay) {
      const hasShiftElsewhere = filteredTechs.some(t => {
        const days = schedules[t.id]?.days;
        return days ? Object.keys(days).length > 0 : false;
      });
      if (hasShiftElsewhere) {
        setSelectedMonth('all');
      }
    }
  }, [selectedMonth, filteredTechs, displayDates, schedules]);

  // Dynamic audit specifically for displayDates
  const filteredAuditResult = useMemo(() => {
    if (selectedMonth === 'all') return auditResult;
    return validateSchedule(technicians, schedules, displayDates, offRequests);
  }, [technicians, schedules, displayDates, offRequests, selectedMonth, auditResult]);

  // Month navigation helpers
  const currentMonthIndex = selectedMonth === 'all' ? -1 : availableMonths.indexOf(selectedMonth);

  const handlePrevMonth = () => {
    if (availableMonths.length === 0) return;
    if (currentMonthIndex <= 0) {
      setSelectedMonth(availableMonths[availableMonths.length - 1]);
    } else {
      setSelectedMonth(availableMonths[currentMonthIndex - 1]);
    }
  };

  const handleNextMonth = () => {
    if (availableMonths.length === 0) return;
    if (currentMonthIndex === -1 || currentMonthIndex >= availableMonths.length - 1) {
      setSelectedMonth(availableMonths[0]);
    } else {
      setSelectedMonth(availableMonths[currentMonthIndex + 1]);
    }
  };

  const getCycleBadge = (mKey: string) => {
    if (mKey === 'all') return null;
    if (mKey === windowCurrentMonthKey) return 'Mês Atual';
    if (mKey === windowNextMonthKey) return 'Próximo Mês';
    return null;
  };

  // Split displayDates by month for header grouping
  const monthGroups: { monthName: string; year: number; dates: string[] }[] = [];
  let currentMonthKey = '';
  let currentGroup: { monthName: string; year: number; dates: string[] } | null = null;

  for (const d of displayDates) {
    const dObj = parseDateKey(d);
    const m = dObj.getMonth();
    const y = dObj.getFullYear();
    const key = `${y}-${m}`;

    if (key !== currentMonthKey) {
      currentMonthKey = key;
      currentGroup = {
        monthName: MONTHS_PT[m],
        year: y,
        dates: [d]
      };
      monthGroups.push(currentGroup);
    } else if (currentGroup) {
      currentGroup.dates.push(d);
    }
  }

  // Pre-index off requests
  const requestsMap = new Map<string, OffRequest>();
  for (const req of offRequests) {
    requestsMap.set(`${req.technicianId}__${req.date}`, req);
  }

  // Pre-index consecutive TB streaks of 7+ days (> 6 consecutive worked days) per technician
  const consecutiveViolationDayMap = useMemo(() => {
    const map = new Map<string, Map<string, { streakLength: number; dayIndexInStreak: number }>>();
    const sortedAllDates = [...dates].sort();

    for (const tech of filteredTechs) {
      const techSched = schedules[tech.id];
      if (!techSched || !techSched.days) continue;

      const techViolationDates = new Map<string, { streakLength: number; dayIndexInStreak: number }>();
      let currentStreak: string[] = [];

      const flushStreak = () => {
        if (currentStreak.length > 6) {
          for (let idx = 0; idx < currentStreak.length; idx++) {
            techViolationDates.set(currentStreak[idx], {
              streakLength: currentStreak.length,
              dayIndexInStreak: idx + 1
            });
          }
        }
        currentStreak = [];
      };

      for (const d of sortedAllDates) {
        const rawShift = techSched.days[d]?.shift;
        if (rawShift && isWorkingShift(rawShift)) {
          currentStreak.push(d);
        } else {
          flushStreak();
        }
      }
      flushStreak();

      if (techViolationDates.size > 0) {
        map.set(tech.id, techViolationDates);
      }
    }

    return map;
  }, [dates, filteredTechs, schedules]);

  const handleCellClick = (tech: Technician, date: string, currentShift: ShiftType | '-') => {
    if (readOnly) return;
    setActivePicker({
      techId: tech.id,
      techName: tech.name,
      date,
      currentShift: currentShift === '-' ? 'TB' : currentShift
    });
  };

  const selectShiftForCell = (shift: ShiftType) => {
    if (!activePicker) return;
    onUpdateShift(activePicker.techId, activePicker.date, shift);
    setActivePicker(null);
  };

  const getShiftBadgeStyle = (shift: string) => {
    const norm = shift === 'T' ? 'TB' : shift === 'F' ? 'FG' : shift === 'FE' ? 'FR' : shift === 'LI' ? 'LIC' : shift === 'AT' ? 'A' : shift;
    const item = SHIFT_TYPES[norm];
    if (item && item.badgeClass) {
      return item.badgeClass;
    }
    return 'bg-[#ffffff] text-[#000000] border border-[#cbd5e1] font-black';
  };

  return (
    <div className="bg-white dark:bg-[#1E1E1E] rounded-xl shadow-sm border border-[#E5E7EB] dark:border-[#2E2E2E] overflow-hidden flex flex-col transition-colors">
      {/* Top Filter and Search Bar */}
      <div className="p-4 border-b border-[#E5E7EB] dark:border-[#2E2E2E] flex flex-wrap items-center justify-between gap-3 bg-[#F4F5F7]/70 dark:bg-[#1A1A1A]">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] dark:text-neutral-400 uppercase tracking-wider mr-1">
            <Filter className="w-3.5 h-3.5" />
            Região DDD:
          </div>

          <button
            onClick={() => setSelectedDDD('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${
              selectedDDD === 'all'
                ? 'bg-[#E1261C] text-white shadow-xs'
                : 'bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E2E2E] border border-[#E5E7EB] dark:border-[#2E2E2E]'
            }`}
          >
            Todos ({technicians.filter(t => t.active !== false).length})
          </button>

          {activeDdds.map(ddd => {
            const count = technicians.filter(t => t.active !== false && t.ddd === ddd).length;
            const isSelected = selectedDDD === String(ddd);
            return (
              <button
                key={ddd}
                onClick={() => setSelectedDDD(String(ddd))}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 tabular-nums ${
                  isSelected
                    ? 'bg-[#E1261C] text-white shadow-xs'
                    : 'bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E2E2E] border border-[#E5E7EB] dark:border-[#2E2E2E]'
                }`}
              >
                <span>DDD {ddd}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-[#B81D15] text-white' : 'bg-[#F4F5F7] dark:bg-[#1E1E1E] text-[#6B7280] dark:text-neutral-300'}`}>
                  {count}
                </span>
              </button>
            );
          })}

          {/* Month Selector Bar na Guia Matriz */}
          <div className="flex items-center gap-1.5 border-l border-[#E5E7EB] dark:border-[#2E2E2E] pl-3 ml-1 flex-wrap">
            <div className="flex items-center gap-1 text-xs font-bold text-[#E1261C] dark:text-red-400 uppercase tracking-wider mr-1">
              <Calendar className="w-3.5 h-3.5" />
              Mês da Escala:
            </div>

            {/* Mês Anterior */}
            <button
              onClick={handlePrevMonth}
              title="Ir para o Mês Anterior"
              className="p-1.5 rounded-lg bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E2E2E] border border-[#E5E7EB] dark:border-[#2E2E2E] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Botões dos Meses Disponíveis */}
            {availableMonths.map(mKey => {
              const [y, m] = mKey.split('-').map(Number);
              const monthNum = String(m).padStart(2, '0');
              const monthName = MONTHS_PT[m - 1] || '';
              const isSelected = selectedMonth === mKey;
              const cycleBadge = getCycleBadge(mKey);
              return (
                <button
                  key={mKey}
                  onClick={() => setSelectedMonth(mKey)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs tabular-nums ${
                    isSelected
                      ? 'bg-[#E1261C] text-white shadow-sm ring-2 ring-[#E1261C]/30'
                      : 'bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E2E2E] border border-[#E5E7EB] dark:border-[#2E2E2E]'
                  }`}
                  title={`Visualizar apenas a escala de ${monthName} de ${y}`}
                >
                  <span>{monthNum}/{y}</span>
                  <span className={`text-[10px] font-normal ${isSelected ? 'text-red-100' : 'text-[#6B7280] dark:text-neutral-400'}`}>
                    ({monthName.slice(0, 3)})
                  </span>
                  {cycleBadge && (
                    <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold ${
                      isSelected ? 'bg-[#B81D15] text-white' : 'bg-red-50 text-[#B81D15] dark:bg-[#E1261C]/20 dark:text-red-300'
                    }`}>
                      {cycleBadge}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Próximo Mês */}
            <button
              onClick={handleNextMonth}
              title="Ir para o Próximo Mês"
              className="p-1.5 rounded-lg bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E2E2E] border border-[#E5E7EB] dark:border-[#2E2E2E] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Todos os Meses */}
            <button
              onClick={() => setSelectedMonth('all')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                selectedMonth === 'all'
                  ? 'bg-[#1F2937] dark:bg-[#E1261C] text-white shadow-xs'
                  : 'bg-white dark:bg-[#262626] text-[#6B7280] dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#2E2E2E] border border-[#E5E7EB] dark:border-[#2E2E2E]'
              }`}
              title="Exibir todos os meses na matriz"
            >
              Todos
            </button>

            </div>
          </div>

        {/* Search, Clear & Save Roster */}
        <div className="flex items-center gap-2 flex-wrap">
          {readOnly ? (
            <div className="px-3 py-1.5 bg-[#F4F5F7] dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs">
              <Eye className="w-3.5 h-3.5 text-[#E1261C]" />
              <span>Modo Somente Leitura (Sem edição)</span>
            </div>
          ) : (
            <>
              {/* Hidden File Input for Excel/CSV/Text Upload */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".xlsx,.xls,.csv,.txt,.tsv"
                className="hidden"
              />

              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 bg-[#1F2937] hover:bg-black dark:bg-[#262626] dark:hover:bg-[#333333] text-white border border-transparent dark:border-[#2E2E2E] rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Importar Escala da Planilha (Excel .xlsx/.xls ou CSV no formato NOME, DDD, ESCALA, datas)"
              >
                <Upload className="w-3.5 h-3.5 text-white" />
                <span>Escala da Planilha</span>
              </button>

              {onOpenGenerator && (
                <button
                  onClick={onOpenGenerator}
                  className="px-3 py-1.5 bg-[#E1261C] hover:bg-[#B81D15] text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="Gerar escala automática (5x2 ou 6x1)"
                >
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                  <span>Gerar Escala</span>
                </button>
              )}

              {onClearSchedule && (
                <button
                  onClick={onClearSchedule}
                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/60 text-[#B81D15] dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Limpar toda a escala gerada"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#E1261C] dark:text-red-400" />
                  <span>Limpar Escala</span>
                </button>
              )}

              <button
                onClick={() => {
                  if (window.confirm('Deseja salvar todas as alterações na escala?')) {
                    onSave?.();
                  }
                }}
                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Salvar alterações no Supabase"
              >
                <Check className="w-3.5 h-3.5 text-white" />
                <span>Salvar Escala</span>
              </button>
            </>
          )}

          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Buscar técnico..."
              className="w-full text-xs bg-white dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg pl-9 pr-3 py-1.5 text-[#1F2937] dark:text-neutral-100 placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#E1261C]"
            />
          </div>
        </div>
      </div>

      {/* Quick Férias (FR) Assignment Bar */}
      {!readOnly && onApplyVacation && activeRosterTechs.length > 0 && (
        <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#2E2E2E] bg-white dark:bg-[#1E1E1E] flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider shrink-0">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#c6e0b4] text-[#000000] font-black text-[11px] border border-emerald-400/50">
              FR
            </span>
            <span className="flex items-center gap-1">
              <Palmtree className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Programar Férias:
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap flex-1">
            <div className="flex items-center gap-1.5">
              <label htmlFor="vacation-tech-select" className="text-[11px] font-semibold text-[#6B7280] dark:text-neutral-400">
                Colaborador:
              </label>
              <select
                id="vacation-tech-select"
                value={vacationTechId}
                onChange={e => {
                  setVacationTechId(e.target.value);
                  setVacationError(null);
                }}
                className="text-xs font-semibold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-2.5 py-1.5 text-[#1F2937] dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 min-w-[210px] max-w-[280px]"
              >
                {activeRosterTechs.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} (DDD {t.ddd})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="vacation-start-date" className="text-[11px] font-semibold text-[#6B7280] dark:text-neutral-400">
                Saída:
              </label>
              <input
                id="vacation-start-date"
                type="date"
                value={vacationStartDate}
                onChange={e => {
                  const val = e.target.value;
                  setVacationStartDate(val);
                  if (vacationEndDate && val && vacationEndDate < val) {
                    setVacationEndDate(val);
                  }
                  setVacationError(null);
                }}
                className="text-xs font-semibold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-2.5 py-1.5 text-[#1F2937] dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="vacation-end-date" className="text-[11px] font-semibold text-[#6B7280] dark:text-neutral-400">
                Retorno:
              </label>
              <input
                id="vacation-end-date"
                type="date"
                value={vacationEndDate}
                min={vacationStartDate || undefined}
                onChange={e => {
                  setVacationEndDate(e.target.value);
                  setVacationError(null);
                }}
                className="text-xs font-semibold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-2.5 py-1.5 text-[#1F2937] dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums"
              />
            </div>

            {vacationDayCount > 0 && (
              <span className="text-[11px] font-bold px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 tabular-nums">
                {vacationDayCount} {vacationDayCount === 1 ? 'dia' : 'dias'} de FR
              </span>
            )}

            <button
              type="button"
              onClick={handleSaveVacation}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="Aplicar FR nos dias selecionados e salvar na escala do colaborador e na matriz"
            >
              <Check className="w-3.5 h-3.5 text-white" />
              <span>Salvar Férias (FR)</span>
            </button>

            {vacationError && (
              <span className="text-xs font-semibold text-[#E1261C] dark:text-red-400">
                {vacationError}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Roster Matrix Table */}
      <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-270px)] border-t border-[#E5E7EB] dark:border-[#2E2E2E]">
        <table className="w-full text-left border-collapse min-w-max select-none">
          <thead>
            {/* Top Month Group Headers */}
            <tr className="bg-[#F4F5F7] dark:bg-[#262626] text-[#1F2937] dark:text-neutral-100 text-xs font-semibold border-b border-[#E5E7EB] dark:border-[#2E2E2E] sticky top-0 z-30">
              <th className="sticky left-0 z-40 bg-[#F4F5F7] dark:bg-[#262626] px-3 py-2 min-w-[220px] w-[220px] border-r border-[#E5E7EB] dark:border-[#2E2E2E]">
                Técnico &amp; Região
              </th>
              <th className="sticky left-[220px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-2 py-2 min-w-[110px] w-[110px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E] text-[11px]">
                Escala (Horário)
              </th>
              <th className="sticky left-[330px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-2 py-2 min-w-[65px] w-[65px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E] text-[11px]">
                TB (Trab)
              </th>
              <th className="sticky left-[395px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-2 py-2 min-w-[65px] w-[65px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E] text-[11px]">
                Folgas
              </th>
              <th className="sticky left-[460px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-2 py-2 min-w-[70px] w-[70px] text-center border-r-2 border-[#D1D5DB] dark:border-[#3A3A3A] text-[11px] shadow-[4px_0_10px_-2px_rgba(0,0,0,0.12)] dark:shadow-[4px_0_10px_-2px_rgba(0,0,0,0.5)]">
                FD (Dupla)
              </th>

              {monthGroups.map((mg, i) => (
                <th
                  key={i}
                  colSpan={mg.dates.length}
                  className="px-4 py-2 text-center border-r border-indigo-200 dark:border-slate-700 bg-indigo-100 text-indigo-900 dark:bg-slate-800 dark:text-indigo-300 font-bold uppercase tracking-wider text-[11px]"
                >
                  {mg.monthName} {mg.year} ({mg.dates.length} dias)
                </th>
              ))}
            </tr>

            {/* Second Header Row: Days of Week */}
            <tr className="bg-[#F4F5F7] dark:bg-[#262626] text-[10px] font-bold text-[#6B7280] dark:text-neutral-300 border-b border-[#E5E7EB] dark:border-[#2E2E2E] sticky top-[33px] z-30">
              <th className="sticky left-0 z-40 bg-[#F4F5F7] dark:bg-[#262626] px-3 py-1.5 min-w-[220px] w-[220px] border-r border-[#E5E7EB] dark:border-[#2E2E2E] text-[#1F2937] dark:text-neutral-100 tabular-nums">
                {filteredTechs.length} colaboradores
              </th>
              <th className="sticky left-[220px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-2 py-1.5 min-w-[110px] w-[110px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E]">
                Turno
              </th>
              <th className="sticky left-[330px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-1 py-1.5 min-w-[65px] w-[65px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E]">
                Total
              </th>
              <th className="sticky left-[395px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-1 py-1.5 min-w-[65px] w-[65px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E]">
                Total
              </th>
              <th className="sticky left-[460px] z-40 bg-[#F4F5F7] dark:bg-[#262626] px-1 py-1.5 min-w-[70px] w-[70px] text-center border-r-2 border-[#D1D5DB] dark:border-[#3A3A3A] shadow-[4px_0_10px_-2px_rgba(0,0,0,0.12)] dark:shadow-[4px_0_10px_-2px_rgba(0,0,0,0.5)]">
                2 Dias
              </th>

              {displayDates.map(d => {
                const dateObj = parseDateKey(d);
                const isSat = isSaturday(d);
                const isSun = isSunday(d);

                let headerBg = 'bg-slate-50 text-slate-700 dark:bg-[#1E1E1E] dark:text-neutral-200';
                if (isSun) headerBg = 'bg-yellow-100 text-yellow-950 font-black dark:bg-yellow-950/70 dark:text-yellow-200';
                else if (isSat) headerBg = 'bg-rose-100 text-rose-950 font-black dark:bg-rose-950/70 dark:text-rose-200';

                return (
                  <th
                    key={d}
                    className={`px-1 py-1 text-center min-w-[34px] w-[34px] border-r border-[#E5E7EB] dark:border-[#2E2E2E] text-[10px] uppercase tracking-tighter tabular-nums ${headerBg}`}
                    title={formatDisplayDate(d)}
                  >
                    <div>{isSun ? 'DOM' : isSat ? 'SÁB' : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'][dateObj.getDay() - 1]}</div>
                    <div className="font-extrabold text-[11px]">{dateObj.getDate()}</div>
                  </th>
                );
              })}
            </tr>

            {/* Third Header Row: ATUANTES DIA */}
            <tr className="bg-emerald-100 text-emerald-950 font-black dark:bg-emerald-950 dark:text-emerald-100 text-[10px] border-b-2 border-emerald-300 dark:border-emerald-800 sticky top-[65px] z-30">
              <th className="sticky left-0 z-40 bg-emerald-100 text-emerald-950 font-black dark:bg-emerald-950 dark:text-emerald-100 px-3 py-1.5 min-w-[220px] w-[220px] border-r border-emerald-300 dark:border-emerald-800 uppercase tracking-wider">
                ATUANTES DIA
              </th>
              <th className="sticky left-[220px] z-40 bg-emerald-100 text-emerald-950 font-black dark:bg-emerald-950 dark:text-emerald-100 px-2 py-1.5 min-w-[110px] w-[110px] text-center border-r border-emerald-300 dark:border-emerald-800">
                -
              </th>
              <th className="sticky left-[330px] z-40 bg-emerald-100 text-emerald-950 font-black dark:bg-emerald-950 dark:text-emerald-100 px-1 py-1.5 min-w-[65px] w-[65px] text-center border-r border-emerald-300 dark:border-emerald-800">
                -
              </th>
              <th className="sticky left-[395px] z-40 bg-emerald-100 text-emerald-950 font-black dark:bg-emerald-950 dark:text-emerald-100 px-1 py-1.5 min-w-[65px] w-[65px] text-center border-r border-emerald-300 dark:border-emerald-800">
                -
              </th>
              <th className="sticky left-[460px] z-40 bg-emerald-100 text-emerald-950 font-black dark:bg-emerald-950 dark:text-emerald-100 px-1 py-1.5 min-w-[70px] w-[70px] text-center border-r-2 border-emerald-300 dark:border-emerald-800 shadow-[4px_0_10px_-2px_rgba(0,0,0,0.12)] dark:shadow-[4px_0_10px_-2px_rgba(0,0,0,0.5)]">
                -
              </th>

              {displayDates.map(d => {
                let workingCount = 0;
                for (const t of filteredTechs) {
                  const s = schedules[t.id]?.days[d]?.shift;
                  if (s && isWorkingShift(s)) workingCount++;
                }

                return (
                  <th
                    key={d}
                    className="px-1 py-1 text-center border-r border-emerald-300 dark:border-emerald-800 font-black text-[11px] bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100 tabular-nums"
                    title={`${workingCount} colaboradores trabalhando`}
                  >
                    {workingCount}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E2E2E] text-xs">
            {filteredTechs.map(tech => {
              const techSched = schedules[tech.id];
              const hasSchedule = !!techSched && Object.keys(techSched.days).length > 0;
              const stats = hasSchedule ? (filteredAuditResult.techStats[tech.id] || {
                totalWorkDays: 0,
                totalOffDays: 0,
                doubleWeekendsCount: 0,
                maxConsecutiveWorkDays: 0
              }) : {
                totalWorkDays: 0,
                totalOffDays: 0,
                doubleWeekendsCount: 0,
                maxConsecutiveWorkDays: 0
              };

              const techViolationMap = consecutiveViolationDayMap.get(tech.id);
              const isTechOnVacation = stats.totalOffDays > 20 && techSched && Object.values(techSched.days).some(d => d.shift === 'FR' || d.shift === 'FE');
              const hasMissingDouble = hasSchedule && stats.doubleWeekendsCount === 0 && !isTechOnVacation;
              const hasConsecutiveViolation = hasSchedule && ((techViolationMap?.size ?? 0) > 0 || stats.maxConsecutiveWorkDays > 6);
              const dddConfig = getDddInfo(tech.ddd);

              return (
                <tr
                  key={tech.id}
                  className="hover:bg-[#F4F5F7] dark:hover:bg-[#262626] transition-colors group"
                >
                  {/* Sticky Column 1: Name and DDD */}
                  <td className="sticky left-0 z-20 bg-white dark:bg-[#1E1E1E] group-hover:bg-[#F4F5F7] dark:group-hover:bg-[#262626] px-3 py-1.5 min-w-[220px] w-[220px] border-r border-[#E5E7EB] dark:border-[#2E2E2E]">
                    <div className="flex items-center justify-between gap-1">
                      <div className="truncate max-w-[175px]">
                        {linkedSupervisorMap?.[tech.id] && onSelectSupervisorFromRow ? (
                          <button
                            type="button"
                            onClick={() => onSelectSupervisorFromRow(linkedSupervisorMap[tech.id].id)}
                            className="text-left font-bold text-[#E1261C] dark:text-red-400 hover:underline block text-xs truncate cursor-pointer flex items-center gap-1"
                            title={`Clique para visualizar a equipe operacional de ${linkedSupervisorMap[tech.id].name}`}
                          >
                            <span className="truncate">{tech.name}</span>
                            <span className="text-[9px] px-1 py-0.2 rounded bg-red-50 dark:bg-[#E1261C]/20 text-[#B81D15] dark:text-red-300 border border-red-200 dark:border-[#E1261C]/40 shrink-0 no-underline">
                              Ver equipe →
                            </span>
                          </button>
                        ) : (
                          <span className="font-semibold text-[#1F2937] dark:text-neutral-100 block text-xs truncate">
                            {tech.name}
                          </span>
                        )}
                        <div className="flex items-center gap-1 flex-wrap mt-0.5">
                          <span className={`inline-block text-[9px] px-1.5 py-0.1 rounded-md font-bold border ${dddConfig?.badge || 'bg-[#F4F5F7]'}`}>
                            DDD {tech.ddd}
                          </span>
                          {leaderNameByTechId?.[tech.id] && (
                            <span
                              className="inline-block text-[9px] px-1.5 py-0.1 rounded-md font-semibold bg-[#F4F5F7] dark:bg-[#262626] text-[#6B7280] dark:text-neutral-300 border border-[#E5E7EB] dark:border-[#2E2E2E] truncate max-w-[105px]"
                              title={`Líder: ${leaderNameByTechId[tech.id]}`}
                            >
                              {leaderNameByTechId[tech.id]}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Warnings if any */}
                      {(hasMissingDouble || hasConsecutiveViolation) && (
                        <div
                          className="text-[#E1261C] p-0.5 cursor-help"
                          title={
                            hasConsecutiveViolation
                              ? `Atingiu ${stats.maxConsecutiveWorkDays} dias seguidos (limite: 6).`
                              : `Sem folga duplada (FD) programada!`
                          }
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Sticky Column 2: Shift Hours (ESCALA) */}
                  <td className="sticky left-[220px] z-20 bg-white dark:bg-[#1E1E1E] group-hover:bg-[#F4F5F7] dark:group-hover:bg-[#262626] px-2 py-1.5 min-w-[110px] w-[110px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E] text-[10px] font-bold text-[#6B7280] dark:text-neutral-400 tabular-nums">
                    {tech.shiftHours || '08:00 AS 16:20'}
                  </td>

                  {/* Sticky Column 3: Total Work */}
                  <td className="sticky left-[330px] z-20 bg-white dark:bg-[#1E1E1E] group-hover:bg-[#F4F5F7] dark:group-hover:bg-[#262626] px-1 py-1.5 min-w-[65px] w-[65px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E] font-bold text-[#166534] dark:text-emerald-400 text-xs tabular-nums">
                    {hasSchedule ? stats.totalWorkDays : '-'}
                  </td>

                  {/* Sticky Column 4: Total Offs */}
                  <td className="sticky left-[395px] z-20 bg-white dark:bg-[#1E1E1E] group-hover:bg-[#F4F5F7] dark:group-hover:bg-[#262626] px-1 py-1.5 min-w-[65px] w-[65px] text-center border-r border-[#E5E7EB] dark:border-[#2E2E2E] font-bold text-[#92400E] dark:text-amber-400 text-xs tabular-nums">
                    {hasSchedule ? stats.totalOffDays : '-'}
                  </td>

                  {/* Sticky Column 5: Double Weekends */}
                  <td className="sticky left-[460px] z-20 bg-white dark:bg-[#1E1E1E] group-hover:bg-[#F4F5F7] dark:group-hover:bg-[#262626] px-1 py-1.5 min-w-[70px] w-[70px] text-center border-r-2 border-[#D1D5DB] dark:border-[#3A3A3A] text-xs shadow-[4px_0_10px_-2px_rgba(0,0,0,0.12)] dark:shadow-[4px_0_10px_-2px_rgba(0,0,0,0.5)] tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-bold text-[10px] ${
                        !hasSchedule
                          ? 'bg-[#F4F5F7] dark:bg-[#262626] text-[#6B7280]'
                          : stats.doubleWeekendsCount > 0
                          ? 'bg-[#FEF3C7] dark:bg-amber-950/70 text-[#92400E] dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                          : 'bg-red-50 dark:bg-red-950/70 text-[#B81D15] dark:text-red-300 border border-red-200 dark:border-red-900'
                      }`}
                    >
                      {hasSchedule && stats.doubleWeekendsCount > 0 && <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />}
                      {hasSchedule ? stats.doubleWeekendsCount : '-'}
                    </span>
                  </td>

                  {/* Day cells */}
                  {displayDates.map(dateKey => {
                    const day = techSched?.days[dateKey];
                    const rawShift = day?.shift;
                    const shift = rawShift ? (rawShift === 'T' ? 'TB' : rawShift === 'F' ? 'FG' : rawShift) : '-';
                    const isSat = isSaturday(dateKey);
                    const isSun = isSunday(dateKey);
                    const offReq = requestsMap.get(`${tech.id}__${dateKey}`);

                    const isWorkedCell = shift === 'TB';
                    const violationInfo = techViolationMap?.get(dateKey);
                    const isViolationCell = Boolean(violationInfo && isWorkedCell);
                    const isViolationThresholdDay = Boolean(violationInfo && violationInfo.dayIndexInStreak >= 7);

                    const badgeStyle =
                      shift === '-'
                        ? 'bg-[#F4F5F7] dark:bg-[#262626] text-[#6B7280] dark:text-neutral-500 font-normal border border-[#E5E7EB] dark:border-[#2E2E2E]'
                        : isViolationThresholdDay
                        ? 'bg-rose-200 text-rose-950 border border-rose-400 ring-1 ring-rose-400/80 font-black dark:bg-rose-900/90 dark:text-white dark:border-rose-400'
                        : isViolationCell
                        ? 'bg-rose-100 text-rose-900 border border-rose-300 font-black dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-700'
                        : isWorkedCell
                        ? 'bg-[#ffffff] text-[#000000] border border-[#cbd5e1] font-black'
                        : getShiftBadgeStyle(shift);
                    const cellBg = isViolationCell
                      ? 'bg-rose-100/90 border-rose-200 dark:bg-rose-950/55 dark:border-rose-900/70'
                      : isSun
                      ? 'bg-yellow-50/30 dark:bg-yellow-950/15 border-[#E5E7EB] dark:border-[#2E2E2E]'
                      : isSat
                      ? 'bg-rose-50/20 dark:bg-rose-950/15 border-[#E5E7EB] dark:border-[#2E2E2E]'
                      : 'border-[#E5E7EB] dark:border-[#2E2E2E]';

                    const violationTooltip = violationInfo
                      ? ` ⚠️ ALERTA CLT: ${violationInfo.streakLength} dias seguidos trabalhados (${violationInfo.dayIndexInStreak}º dia da sequência — máximo: 6 dias)`
                      : '';

                    return (
                      <td
                        key={dateKey}
                        onClick={readOnly ? undefined : () => handleCellClick(tech, dateKey, (shift === '-' ? 'TB' : shift) as ShiftType)}
                        className={`p-0.5 text-center border-r transition-all relative ${
                          readOnly ? 'cursor-default' : 'cursor-pointer hover:ring-2 hover:ring-[#E1261C] hover:z-10'
                        } ${cellBg}`}
                        title={
                          (readOnly
                            ? `${tech.name} - ${formatDisplayDate(dateKey)}: ${shift}`
                            : `${tech.name} - ${formatDisplayDate(dateKey)}: ${shift} - Clique para alterar a escala`) +
                          violationTooltip
                        }
                      >
                        <div className="w-full h-7 flex items-center justify-center relative">
                          <span
                            className={`w-7 h-5 flex items-center justify-center text-[10px] rounded-xs transition-transform ${badgeStyle}`}
                          >
                            {shift}
                          </span>

                          {/* Indicator for Off Request */}
                          {offReq && (
                            <div
                              onClick={readOnly ? undefined : (e) => {
                                e.stopPropagation();
                                onOpenRequests(tech.id);
                              }}
                              className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border border-white dark:border-[#1E1E1E] shadow-2xs ${
                                readOnly ? 'cursor-default' : 'cursor-pointer'
                              } ${
                                (offReq.status === 'aprovado' || offReq.status === 'atendido')
                                  ? 'bg-emerald-600 ring-1 ring-emerald-300'
                                  : (offReq.status === 'reprovado' || offReq.status === 'recusado')
                                  ? 'bg-[#E1261C] ring-1 ring-red-300'
                                  : 'bg-amber-400 animate-pulse ring-1 ring-amber-200'
                              }`}
                              title={
                                (offReq.status === 'aprovado' || offReq.status === 'atendido')
                                  ? `Folga Aprovada (Verde): ${offReq.reasonCategory} - ${offReq.notes.join(', ')}`
                                  : (offReq.status === 'reprovado' || offReq.status === 'recusado')
                                  ? `Folga Reprovada (Vermelha): ${offReq.reasonCategory} - ${offReq.notes.join(', ')}`
                                  : `Solicitação em Análise (Amarela): ${offReq.reasonCategory} - ${offReq.notes.join(', ')}`
                              }
                            />
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Centered Shift Selection Modal */}
      {activePicker && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setActivePicker(null)}
        >
          <div
            ref={pickerRef}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#1E1E1E] rounded-2xl max-w-md w-full p-5 shadow-2xl border border-[#E5E7EB] dark:border-[#2E2E2E] animate-in zoom-in-95"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB] dark:border-[#2E2E2E] mb-3">
              <div>
                <h3 className="font-extrabold text-base text-[#1F2937] dark:text-white">
                  Alterar Escala do Dia
                </h3>
                <p className="text-xs text-[#E1261C] dark:text-red-400 font-semibold">
                  {activePicker.techName} &bull; {formatDisplayDate(activePicker.date)} (Atual: {activePicker.currentShift})
                </p>
              </div>
              <button
                onClick={() => setActivePicker(null)}
                className="p-1.5 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white rounded-lg hover:bg-[#F4F5F7] dark:hover:bg-[#262626] transition-colors cursor-pointer"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs font-semibold text-[#6B7280] dark:text-neutral-400 mb-2">
              Selecione qualquer nomenclatura da legenda oficial:
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
              {OFFICIAL_LEGEND_ITEMS.map(item => (
                <button
                  key={item.type}
                  onClick={() => selectShiftForCell(item.type)}
                  style={{
                    backgroundColor: item.bgColor,
                    color: '#000000',
                    borderColor: item.borderColor
                  }}
                  className="flex items-center gap-2 p-2 rounded-xl border text-left cursor-pointer hover:brightness-95 hover:scale-[1.02] transition-all shadow-2xs"
                >
                  <span
                    style={{
                      backgroundColor: item.bgColor,
                      borderColor: item.borderColor,
                      color: '#000000'
                    }}
                    className="w-8 h-6 flex items-center justify-center text-xs font-black rounded-sm border shadow-2xs shrink-0"
                  >
                    {item.shortLabel}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black truncate leading-tight text-[#000000]">
                      {item.label}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between text-xs text-[#6B7280] dark:text-neutral-400">
              <span>⚠️ Todas interrompem a contagem de dias exceto TB</span>
              <button
                onClick={() => setActivePicker(null)}
                className="px-3 py-1.5 rounded-lg bg-[#F4F5F7] dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 font-semibold hover:bg-neutral-200 dark:hover:bg-[#333333] cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Legenda */}
      <div className="p-4 border-t border-[#E5E7EB] dark:border-[#2E2E2E] bg-[#F4F5F7]/80 dark:bg-[#1A1A1A] flex flex-col gap-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-950 border border-emerald-300 font-black text-xs uppercase tracking-wider shadow-2xs">
              LEGENDA OFICIAL SPI (13 SIGLAS)
            </span>
            <span className="text-xs font-semibold text-[#6B7280] dark:text-neutral-300">
              Disponível para seleção em todos os dias e colaboradores
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-[11px] font-bold text-[#92400E] dark:text-amber-300 bg-[#FEF3C7] dark:bg-amber-950/60 border border-amber-300 dark:border-amber-900/60 px-2.5 py-1 rounded-lg">
              ⚠️ Regra: Todas as nomenclaturas zeram a sequência, exceto <strong>TB</strong> (Trabalho).
            </div>
            <div className="text-[11px] font-bold text-rose-950 dark:text-rose-200 bg-rose-100/90 dark:bg-rose-950/55 border border-rose-200 dark:border-rose-900/70 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-700 dark:text-rose-300 shrink-0" />
              <span><strong>Alerta Vermelho Claro:</strong> 7 ou mais dias seguidos de <strong>TB</strong> (acima do limite CLT de 6 dias).</span>
            </div>
          </div>
        </div>

        {/* Legend grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
          {OFFICIAL_LEGEND_ITEMS.map(item => (
            <div
              key={item.type}
              style={{
                backgroundColor: item.bgColor,
                borderColor: item.borderColor
              }}
              className="flex items-center gap-2 p-2 rounded-lg border shadow-2xs transition-transform hover:scale-[1.01]"
            >
              <span
                style={{
                  backgroundColor: item.bgColor,
                  borderColor: item.borderColor,
                  color: '#000000'
                }}
                className="w-9 h-6 flex items-center justify-center font-black text-xs rounded-xs border shadow-2xs shrink-0"
              >
                {item.shortLabel}
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-black text-xs truncate text-[#000000]">
                  {item.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="text-[11px] text-[#6B7280] dark:text-neutral-400 text-center sm:text-left">
          {readOnly ? (
            <span>🔒 <strong>Modo Somente Leitura:</strong> Esta conta possui acesso exclusivo de visualização da matriz e do dashboard de análises. Nenhuma alteração na escala é permitida.</span>
          ) : (
            <span>💡 Para alterar a escala de qualquer colaborador em qualquer dia, basta <strong>clicar sobre a célula do dia</strong> na tabela e escolher a opção desejada.</span>
          )}
        </div>
      </div>
    </div>
  );
};
