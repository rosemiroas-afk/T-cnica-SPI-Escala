import React, { useEffect, useMemo, useState } from 'react';
import { Technician, TechnicianSchedule, SchedulePeriod, OffRequest, OFFICIAL_LEGEND_ITEMS, SHIFT_TYPES } from '../types';
import { AuditResult, isWorkingShift } from '../utils/validator';
import { getDddInfo } from '../data/defaultTechnicians';
import { MONTHS_PT, getCurrentAndNextMonthWindow } from '../utils/dateUtils';
import {
  BarChart3,
  Users,
  Calendar,
  AlertTriangle,
  Clock,
  ShieldCheck,
  PieChart,
  Activity,
  MapPin,
  HeartHandshake,
  Sun,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Coffee,
  CalendarDays,
  UserCheck
} from 'lucide-react';

interface AnalyticsDashboardProps {
  technicians: Technician[];
  schedules: Record<string, TechnicianSchedule>;
  dates: string[];
  period: SchedulePeriod;
  auditResult: AuditResult;
  offRequests: OffRequest[];
  darkMode: boolean;
  scopeTitle?: string;
  leaderNameByTechId?: Record<string, string>;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  technicians,
  schedules,
  dates,
  period,
  auditResult,
  offRequests,
  darkMode,
  scopeTitle,
  leaderNameByTechId = {}
}) => {
  const { currentMonthKey, nextMonthKey, allowedMonthSet } = useMemo(() => getCurrentAndNextMonthWindow(), []);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const d of dates) {
      const mKey = d.slice(0, 7);
      if (allowedMonthSet.has(mKey)) set.add(mKey);
    }
    return Array.from(set).sort();
  }, [dates, allowedMonthSet]);

  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>('all');

  useEffect(() => {
    if (selectedMonthFilter !== 'all' && !availableMonths.includes(selectedMonthFilter)) {
      setSelectedMonthFilter('all');
    }
  }, [availableMonths, selectedMonthFilter]);

  const filteredDates = useMemo(() => {
    if (selectedMonthFilter === 'all') return dates;
    return dates.filter(d => d.startsWith(selectedMonthFilter));
  }, [dates, selectedMonthFilter]);

  const defaultToday = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;
    return filteredDates.includes(todayStr) ? todayStr : (filteredDates[0] || `${currentMonthKey}-01`);
  }, [filteredDates, currentMonthKey]);

  const bestInitialDay = useMemo(() => {
    const hasDataOn = (dayKey: string) =>
      technicians.some(t => t.active !== false && Boolean(schedules[t.id]?.days?.[dayKey]?.shift));

    if (hasDataOn(defaultToday)) return defaultToday;
    const firstScheduled = filteredDates.find(d => hasDataOn(d));
    return firstScheduled || defaultToday;
  }, [technicians, schedules, filteredDates, defaultToday]);

  const [selectedDay, setSelectedDay] = useState<string>(bestInitialDay);
  const [dayStatusFilter, setDayStatusFilter] = useState<'all' | 'working' | 'vacation' | 'off' | 'leave'>('all');

  // Auto-sync selectedDay whenever Supervisor / Consolidated scope, month filter or schedules change
  useEffect(() => {
    setSelectedDay(curr => {
      if (curr && filteredDates.includes(curr)) {
        const hasDataOnCurr = technicians.some(t => t.active !== false && Boolean(schedules[t.id]?.days?.[curr]?.shift));
        if (hasDataOnCurr || filteredDates.includes(defaultToday)) {
          return curr;
        }
      }
      return bestInitialDay;
    });
  }, [bestInitialDay, filteredDates, technicians, schedules, defaultToday]);

  const activeTechs = useMemo(
    () => technicians.filter(t => t.active !== false),
    [technicians]
  );

  // Compute stats for the selected day
  const currentDayStats = useMemo(() => {
    const totalActive = activeTechs.length;
    const hasAnyScheduleOnDay = activeTechs.some(t => Boolean(schedules[t.id]?.days?.[selectedDay]?.shift));

    const working: Array<{ tech: Technician; shift: string; label: string; badgeClass?: string }> = [];
    const vacation: Array<{ tech: Technician; shift: string; label: string; badgeClass?: string }> = [];
    const off: Array<{ tech: Technician; shift: string; label: string; badgeClass?: string }> = [];
    const leave: Array<{ tech: Technician; shift: string; label: string; badgeClass?: string }> = [];
    const unscheduled: Array<{ tech: Technician; shift: string; label: string; badgeClass?: string }> = [];

    activeTechs.forEach(tech => {
      const dayData = schedules[tech.id]?.days?.[selectedDay];
      if (!dayData?.shift) {
        unscheduled.push({
          tech,
          shift: '-',
          label: 'Sem escala salva',
          badgeClass: 'bg-[#F3F4F6] text-[#6B7280] border-[#D1D5DB]'
        });
        return;
      }

      const rawShift = dayData.shift;
      const shift = rawShift === 'T' ? 'TB' : rawShift === 'F' ? 'FG' : rawShift === 'FE' ? 'FR' : rawShift === 'LI' ? 'LIC' : rawShift === 'AT' ? 'A' : rawShift;
      const shiftMeta = SHIFT_TYPES[shift] || SHIFT_TYPES['TB'];

      if (isWorkingShift(shift)) {
        working.push({
          tech,
          shift: 'TB',
          label: 'Dia Trabalhado',
          badgeClass: shiftMeta.badgeClass
        });
      } else if (shift === 'FR') {
        vacation.push({
          tech,
          shift: 'FR',
          label: 'Férias',
          badgeClass: shiftMeta.badgeClass
        });
      } else if (shift === 'LIC' || shift === 'A' || shift === 'LP' || shift === 'TR') {
        let label = 'Afastado';
        if (shift === 'LIC') label = 'Afastado / Licença';
        else if (shift === 'LP') label = 'Licença';
        else if (shift === 'TR') label = 'Treinamento';
        leave.push({
          tech,
          shift,
          label,
          badgeClass: shiftMeta.badgeClass
        });
      } else {
        let label = 'Folga Regular';
        if (shift === 'FD') label = 'Folga Duplada';
        else if (shift === 'FB') label = 'Folga Banco';
        else if (shift === 'FP') label = 'Folga Parcial';
        else if (shift === 'FC') label = 'Folga Compensada';
        else if (shift === 'FM') label = 'Folga Municipal';
        else if (shift === 'FN') label = 'Feriado Nacional';
        off.push({
          tech,
          shift,
          label,
          badgeClass: shiftMeta.badgeClass
        });
      }
    });

    const workPct = totalActive > 0 ? Math.round((working.length / totalActive) * 100) : 0;
    const vacationPct = totalActive > 0 ? Math.round((vacation.length / totalActive) * 100) : 0;
    const offPct = totalActive > 0 ? Math.round((off.length / totalActive) * 100) : 0;
    const leavePct = totalActive > 0 ? Math.round((leave.length / totalActive) * 100) : 0;

    return {
      totalActive,
      hasAnyScheduleOnDay,
      working,
      vacation,
      off,
      leave,
      unscheduled,
      workPct,
      vacationPct,
      offPct,
      leavePct
    };
  }, [activeTechs, schedules, selectedDay]);

  const handleDayOffset = (offset: number) => {
    const currentIndex = filteredDates.indexOf(selectedDay);
    if (currentIndex === -1) return;
    const nextIndex = currentIndex + offset;
    if (nextIndex >= 0 && nextIndex < filteredDates.length) {
      setSelectedDay(filteredDates[nextIndex]);
    }
  };

  const isToday = selectedDay === defaultToday;

  const formatFullDate = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split('-');
      const dt = new Date(Number(y), Number(m) - 1, Number(d));
      const weekday = dt.toLocaleDateString('pt-BR', { weekday: 'long' });
      const monthName = dt.toLocaleDateString('pt-BR', { month: 'long' });
      const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
      return `${d} de ${monthName} de ${y} (${capitalizedWeekday})`;
    } catch {
      return dateStr;
    }
  };

  // Compute period-wide analytics metrics strictly from scheduled cells
  const stats = useMemo(() => {
    let totalWorkDays = 0;
    let totalOffDays = 0;
    let totalScheduledCells = 0;
    const shiftTypeCounts: Record<string, number> = {};
    const dddCounts: Record<number, number> = {};
    const dailyWorkingCounts: Record<string, number> = {};
    const scheduledDateSet = new Set<string>();

    OFFICIAL_LEGEND_ITEMS.forEach(item => {
      shiftTypeCounts[item.type] = 0;
    });

    filteredDates.forEach(d => {
      dailyWorkingCounts[d] = 0;
    });

    activeTechs.forEach(t => {
      dddCounts[t.ddd] = (dddCounts[t.ddd] || 0) + 1;

      const techSched = schedules[t.id];
      if (techSched && techSched.days) {
        filteredDates.forEach(d => {
          const dayInfo = techSched.days[d];
          if (!dayInfo?.shift) return;

          scheduledDateSet.add(d);
          totalScheduledCells++;
          const rawShift = dayInfo.shift;
          const shift = rawShift === 'T' ? 'TB' : rawShift === 'F' ? 'FG' : rawShift === 'FE' ? 'FR' : rawShift === 'LI' ? 'LIC' : rawShift === 'AT' ? 'A' : rawShift;
          shiftTypeCounts[shift] = (shiftTypeCounts[shift] || 0) + 1;

          if (isWorkingShift(shift)) {
            totalWorkDays++;
            dailyWorkingCounts[d] = (dailyWorkingCounts[d] || 0) + 1;
          } else {
            totalOffDays++;
          }
        });
      }
    });

    const scheduledDaysCount = scheduledDateSet.size;
    const workPercentage = totalScheduledCells > 0 ? Math.round((totalWorkDays / totalScheduledCells) * 100) : 0;

    const pendingReqs = offRequests.filter(r => r.status === 'pendente').length;
    const approvedReqs = offRequests.filter(r => r.status === 'aprovado' || r.status === 'atendido').length;

    const avgDailyWorking = scheduledDaysCount > 0 ? Math.round(totalWorkDays / scheduledDaysCount) : 0;

    return {
      totalWorkDays,
      totalOffDays,
      totalCells: totalScheduledCells,
      scheduledDaysCount,
      workPercentage,
      shiftTypeCounts,
      dddCounts,
      dailyWorkingCounts,
      pendingReqs,
      approvedReqs,
      avgDailyWorking
    };
  }, [activeTechs, schedules, filteredDates, offRequests]);

  // Supervisor / Team breakdown strictly within visible activeTechs (when multiple leaders exist in scope)
  const supervisorBreakdown = useMemo(() => {
    const groups = new Map<string, { name: string; total: number; workingToday: number; offToday: number }>();
    activeTechs.forEach(t => {
      const supName = leaderNameByTechId[t.id];
      if (!supName) return;
      const entry = groups.get(supName) || { name: supName, total: 0, workingToday: 0, offToday: 0 };
      entry.total += 1;
      const shift = schedules[t.id]?.days?.[selectedDay]?.shift;
      if (shift) {
        if (isWorkingShift(shift)) entry.workingToday += 1;
        else entry.offToday += 1;
      }
      groups.set(supName, entry);
    });
    return Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [activeTechs, leaderNameByTechId, schedules, selectedDay]);

  const formatDateLabel = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split('-');
      const dt = new Date(Number(y), Number(m) - 1, Number(d));
      const weekday = dt.toLocaleDateString('pt-BR', { weekday: 'short' });
      return `${d}/${m} (${weekday})`;
    } catch {
      return dateStr;
    }
  };

  const filteredDayTechs = useMemo(() => {
    if (dayStatusFilter === 'working') return currentDayStats.working;
    if (dayStatusFilter === 'vacation') return currentDayStats.vacation;
    if (dayStatusFilter === 'off') return currentDayStats.off;
    if (dayStatusFilter === 'leave') return currentDayStats.leave;
    return [
      ...currentDayStats.working,
      ...currentDayStats.vacation,
      ...currentDayStats.off,
      ...currentDayStats.leave,
      ...currentDayStats.unscheduled
    ];
  }, [dayStatusFilter, currentDayStats]);

  const scheduledDatesForDailyGrid = useMemo(() => {
    const withData = filteredDates.filter(d =>
      activeTechs.some(t => Boolean(schedules[t.id]?.days?.[d]?.shift))
    );
    return withData.length > 0 ? withData : filteredDates;
  }, [filteredDates, activeTechs, schedules]);

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Top Executive Header Card */}
      <div
        className={`p-6 rounded-2xl border shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
          darkMode
            ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white'
            : 'bg-white border-[#E5E7EB] text-[#1F2937]'
        }`}
      >
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="p-2 rounded-xl bg-[#E1261C] text-white shadow-sm shadow-[#E1261C]/20">
              <BarChart3 className="w-5 h-5" />
            </span>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Dashboard & Análise Operacional
            </h2>
          </div>
          <p className={`text-xs sm:text-sm ${darkMode ? 'text-neutral-400' : 'text-[#6B7280]'}`}>
            {scopeTitle
              ? `${scopeTitle} · Escala ${period.regime || '6x1'} · ${period.name}`
              : `Visão gerencial da Escala ${period.regime || '6x1'} · Período: ${period.name}`}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Seletor de Mês (Apenas Mês Atual e Próximo) */}
          <div className="flex items-center gap-1 bg-[#F4F5F7] dark:bg-[#262626] p-1 rounded-xl border border-[#E5E7EB] dark:border-[#3A3A3A]">
            {availableMonths.map(mKey => {
              const [y, m] = mKey.split('-').map(Number);
              const label = `${String(m).padStart(2, '0')}/${y} (${MONTHS_PT[m - 1].slice(0, 3)})`;
              const isSelected = selectedMonthFilter === mKey;
              return (
                <button
                  key={mKey}
                  type="button"
                  onClick={() => setSelectedMonthFilter(mKey)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer tabular-nums ${
                    isSelected
                      ? 'bg-[#E1261C] text-white shadow-xs'
                      : 'text-[#6B7280] dark:text-neutral-300 hover:text-[#1F2937] dark:hover:text-white'
                  }`}
                  title={mKey === currentMonthKey ? 'Mês Atual' : mKey === nextMonthKey ? 'Próximo Mês' : label}
                >
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedMonthFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                selectedMonthFilter === 'all'
                  ? 'bg-[#1F2937] dark:bg-[#E1261C] text-white shadow-xs'
                  : 'text-[#6B7280] dark:text-neutral-300 hover:text-[#1F2937] dark:hover:text-white'
              }`}
              title="Exibir Mês Atual e Próximo Mês"
            >
              Atual + Próximo
            </button>
          </div>

          <div
            className={`px-4 py-2 rounded-xl border text-center tabular-nums ${
              darkMode ? 'bg-[#262626] border-[#3A3A3A] text-neutral-200' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
            }`}
          >
            <span className="block text-[10px] uppercase font-bold tracking-wider text-[#6B7280] dark:text-neutral-400">
              Conformidade Legal
            </span>
            <span className={`text-lg font-black ${auditResult.score >= 90 ? 'text-[#166534] dark:text-emerald-400' : 'text-[#E1261C]'}`}>
              {auditResult.score}%
            </span>
          </div>

          <div
            className={`px-4 py-2 rounded-xl border text-center tabular-nums ${
              darkMode ? 'bg-[#262626] border-[#3A3A3A] text-neutral-200' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
            }`}
          >
            <span className="block text-[10px] uppercase font-bold tracking-wider text-[#6B7280] dark:text-neutral-400">
              Colaboradores
            </span>
            <span className="text-lg font-black text-[#E1261C] dark:text-red-400">
              {activeTechs.length}
            </span>
          </div>
        </div>
      </div>

      {/* Status da Escala Diária */}
      <div
        className={`p-6 rounded-2xl border shadow-xs transition-all ${
          darkMode
            ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white'
            : 'bg-white border-[#E5E7EB] text-[#1F2937]'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E5E7EB] dark:border-[#2E2E2E]">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-[#E1261C] text-white flex items-center justify-center shadow-sm shrink-0">
              <CalendarDays className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#E1261C] dark:text-red-400">
                  Status da Escala Diária
                </span>
                {isToday && (
                  <span className="text-[11px] font-bold text-[#166534] dark:text-emerald-400">
                    · Dia Atual
                  </span>
                )}
                {!currentDayStats.hasAnyScheduleOnDay && activeTechs.length > 0 && (
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    · Sem escala salva nesta data
                  </span>
                )}
              </div>
              <h3 className="text-lg sm:text-xl font-black mt-0.5 text-[#1F2937] dark:text-white">
                {formatFullDate(selectedDay)}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!isToday && (
              <button
                onClick={() => setSelectedDay(defaultToday)}
                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-[#E1261C] hover:bg-[#B81D15] text-white shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>Ir para Hoje</span>
              </button>
            )}

            <div className="flex items-center border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-xl overflow-hidden bg-white dark:bg-[#262626] shadow-2xs">
              <button
                onClick={() => handleDayOffset(-1)}
                disabled={filteredDates.indexOf(selectedDay) <= 0}
                className="p-2 hover:bg-[#F4F5F7] dark:hover:bg-[#333333] text-[#1F2937] dark:text-neutral-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                title="Dia anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={selectedDay}
                onChange={e => setSelectedDay(e.target.value)}
                className="text-xs font-bold px-2 py-1.5 bg-transparent border-x border-[#E5E7EB] dark:border-[#3A3A3A] text-[#1F2937] dark:text-white cursor-pointer focus:outline-hidden tabular-nums"
              >
                {filteredDates.map(d => (
                  <option key={d} value={d} className="bg-white dark:bg-[#262626] text-[#1F2937] dark:text-white">
                    {formatDateLabel(d)} {d === defaultToday ? '★ Hoje' : ''}
                  </option>
                ))}
              </select>

              <button
                onClick={() => handleDayOffset(1)}
                disabled={filteredDates.indexOf(selectedDay) >= filteredDates.length - 1}
                className="p-2 hover:bg-[#F4F5F7] dark:hover:bg-[#333333] text-[#1F2937] dark:text-neutral-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                title="Próximo dia"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 4 Daily KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          {/* Card Trabalhando (TB) */}
          <button
            type="button"
            onClick={() => setDayStatusFilter(dayStatusFilter === 'working' ? 'all' : 'working')}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              dayStatusFilter === 'working' ? 'ring-2 ring-[#166534]' : ''
            } ${
              darkMode
                ? 'bg-emerald-950/30 border-emerald-900/60 text-emerald-100'
                : 'bg-[#DCFCE7]/60 border-[#86EFAC] text-[#166534]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider">
                Trabalhando (TB)
              </span>
              <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-[#166534] text-white tabular-nums">
                {currentDayStats.workPct}%
              </span>
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-black text-[#166534] dark:text-emerald-400">
                {currentDayStats.working.length}
              </span>
              <span className="text-xs font-semibold opacity-80">
                de {currentDayStats.totalActive} colaboradores
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-2 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" />
              <span>Efetivo atuante escalado</span>
            </p>
          </button>

          {/* Card Em Férias (FR) */}
          <button
            type="button"
            onClick={() => setDayStatusFilter(dayStatusFilter === 'vacation' ? 'all' : 'vacation')}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              dayStatusFilter === 'vacation' ? 'ring-2 ring-sky-600' : ''
            } ${
              darkMode
                ? 'bg-sky-950/30 border-sky-900/60 text-sky-100'
                : 'bg-[#E0F2FE]/60 border-[#BAE6FD] text-[#075985]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider">
                Em Férias (FR)
              </span>
              <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-[#075985] text-white tabular-nums">
                {currentDayStats.vacationPct}%
              </span>
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-black text-[#075985] dark:text-sky-400">
                {currentDayStats.vacation.length}
              </span>
              <span className="text-xs font-semibold opacity-80">
                de {currentDayStats.totalActive} colaboradores
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-2 flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5" />
              <span>Em período oficial de férias</span>
            </p>
          </button>

          {/* Card Em Folga */}
          <button
            type="button"
            onClick={() => setDayStatusFilter(dayStatusFilter === 'off' ? 'all' : 'off')}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              dayStatusFilter === 'off' ? 'ring-2 ring-[#4B5563]' : ''
            } ${
              darkMode
                ? 'bg-[#262626] border-[#3A3A3A] text-neutral-100'
                : 'bg-[#F3F4F6] border-[#D1D5DB] text-[#4B5563]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider">
                Em Folga (FD/FB/FP/FG)
              </span>
              <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-[#333333] text-white tabular-nums">
                {currentDayStats.offPct}%
              </span>
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-black text-[#1F2937] dark:text-white">
                {currentDayStats.off.length}
              </span>
              <span className="text-xs font-semibold opacity-80">
                de {currentDayStats.totalActive} colaboradores
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-2 flex items-center gap-1.5">
              <Coffee className="w-3.5 h-3.5" />
              <span>Folga semanal, banco ou duplada</span>
            </p>
          </button>

          {/* Card Afastados / Licença */}
          <button
            type="button"
            onClick={() => setDayStatusFilter(dayStatusFilter === 'leave' ? 'all' : 'leave')}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              dayStatusFilter === 'leave' ? 'ring-2 ring-[#E1261C]' : ''
            } ${
              darkMode
                ? 'bg-red-950/30 border-red-900/60 text-red-100'
                : 'bg-red-50 border-red-200 text-[#991B1B]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider">
                Afastado / Licença
              </span>
              <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-[#E1261C] text-white tabular-nums">
                {currentDayStats.leavePct}%
              </span>
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-black text-[#E1261C] dark:text-red-400">
                {currentDayStats.leave.length}
              </span>
              <span className="text-xs font-semibold opacity-80">
                de {currentDayStats.totalActive} colaboradores
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-2 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Licença, treinamento ou afastamento</span>
            </p>
          </button>
        </div>

        {/* Daily Collaborator Status List */}
        <div className="mt-5 pt-4 border-t border-[#E5E7EB] dark:border-[#2E2E2E]">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F2937] dark:text-neutral-200">
              <UserCheck className="w-4 h-4 text-[#E1261C]" />
              <span>Colaboradores por Situação em {selectedDay.split('-')[2]}/{selectedDay.split('-')[1]}:</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => setDayStatusFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  dayStatusFilter === 'all'
                    ? 'bg-[#1F2937] text-white dark:bg-[#E1261C]'
                    : 'bg-[#F4F5F7] dark:bg-[#262626] text-[#6B7280] dark:text-neutral-300 hover:bg-[#E5E7EB]'
                }`}
              >
                Todos ({currentDayStats.totalActive})
              </button>
              <button
                onClick={() => setDayStatusFilter('working')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  dayStatusFilter === 'working'
                    ? 'bg-[#166534] text-white'
                    : 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                }`}
              >
                Trabalhando ({currentDayStats.working.length} · {currentDayStats.workPct}%)
              </button>
              <button
                onClick={() => setDayStatusFilter('vacation')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  dayStatusFilter === 'vacation'
                    ? 'bg-[#075985] text-white'
                    : 'bg-[#E0F2FE] text-[#075985] border border-[#BAE6FD]'
                }`}
              >
                Férias ({currentDayStats.vacation.length} · {currentDayStats.vacationPct}%)
              </button>
              <button
                onClick={() => setDayStatusFilter('off')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  dayStatusFilter === 'off'
                    ? 'bg-[#333333] text-white'
                    : 'bg-[#F3F4F6] text-[#4B5563] border border-[#D1D5DB]'
                }`}
              >
                Folga ({currentDayStats.off.length} · {currentDayStats.offPct}%)
              </button>
              {currentDayStats.leave.length > 0 && (
                <button
                  onClick={() => setDayStatusFilter('leave')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                    dayStatusFilter === 'leave'
                      ? 'bg-[#E1261C] text-white'
                      : 'bg-red-50 text-[#991B1B] border border-red-200'
                  }`}
                >
                  Afastados ({currentDayStats.leave.length} · {currentDayStats.leavePct}%)
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto pr-1">
            {filteredDayTechs.length === 0 ? (
              <div className="col-span-full py-4 text-center text-xs text-[#6B7280] dark:text-neutral-400">
                Nenhum colaborador nesta categoria para o dia selecionado.
              </div>
            ) : (
              filteredDayTechs.map(item => (
                <div
                  key={item.tech.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                    darkMode ? 'bg-[#262626] border-[#3A3A3A]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-xs text-[#1F2937] dark:text-white block truncate" title={item.tech.name}>
                      {item.tech.name}
                    </span>
                    <span className="text-[10px] text-[#6B7280] dark:text-neutral-400 block truncate">
                      DDD {item.tech.ddd} · {item.tech.shiftHours || 'Normal'}
                      {leaderNameByTechId[item.tech.id] ? ` · ${leaderNameByTechId[item.tech.id]}` : ''}
                    </span>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 border ${
                      item.badgeClass || 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]'
                    }`}
                    title={item.label}
                  >
                    {item.shift}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Period Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className={`p-5 rounded-2xl border shadow-xs flex items-center justify-between ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-400">
              Total de Dias Trabalhados
            </p>
            <h3 className="text-2xl font-black mt-1 text-[#166534] dark:text-emerald-400 tabular-nums">
              {stats.totalWorkDays}
            </h3>
            <p className="text-[11px] mt-1 text-[#6B7280] dark:text-neutral-400 tabular-nums">
              Média de {stats.avgDailyWorking} atuantes/dia ({stats.workPercentage}%)
            </p>
          </div>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${darkMode ? 'bg-emerald-950 text-emerald-400' : 'bg-[#DCFCE7] text-[#166534]'}`}>
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        <div
          className={`p-5 rounded-2xl border shadow-xs flex items-center justify-between ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-400">
              Folgas e Afastamentos
            </p>
            <h3 className="text-2xl font-black mt-1 text-[#1F2937] dark:text-white tabular-nums">
              {stats.totalOffDays}
            </h3>
            <p className="text-[11px] mt-1 text-[#6B7280] dark:text-neutral-400 tabular-nums">
              {stats.totalCells > 0 ? Math.round((stats.totalOffDays / stats.totalCells) * 100) : 0}% do período escalado
            </p>
          </div>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${darkMode ? 'bg-[#262626] text-neutral-300' : 'bg-[#F3F4F6] text-[#4B5563]'}`}>
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div
          className={`p-5 rounded-2xl border shadow-xs flex items-center justify-between ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-400">
              Solicitações de Folga
            </p>
            <h3 className="text-2xl font-black mt-1 text-[#166534] dark:text-emerald-400 tabular-nums">
              {stats.approvedReqs}
            </h3>
            <p className="text-[11px] mt-1 text-[#6B7280] dark:text-neutral-400 tabular-nums">
              {stats.pendingReqs} pendentes de análise
            </p>
          </div>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${darkMode ? 'bg-[#262626] text-emerald-400' : 'bg-[#F4F5F7] text-[#166534]'}`}>
            <HeartHandshake className="w-6 h-6" />
          </div>
        </div>

        <div
          className={`p-5 rounded-2xl border shadow-xs flex items-center justify-between ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-400">
              Auditoria & Conflitos
            </p>
            <h3
              className={`text-2xl font-black mt-1 tabular-nums ${
                auditResult.issues.length > 0 ? 'text-[#E1261C]' : 'text-[#166534] dark:text-emerald-400'
              }`}
            >
              {auditResult.issues.length}
            </h3>
            <p className="text-[11px] mt-1 text-[#6B7280] dark:text-neutral-400">
              {auditResult.issues.length === 0 ? 'Nenhum conflito detectado' : 'Requer atenção do gestor'}
            </p>
          </div>
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center ${
              auditResult.issues.length > 0
                ? 'bg-red-50 text-[#E1261C] dark:bg-red-950/60 dark:text-red-400'
                : 'bg-[#DCFCE7] text-[#166534] dark:bg-emerald-950 dark:text-emerald-400'
            }`}
          >
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Breakdown Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div
          className={`lg:col-span-2 p-6 rounded-2xl border shadow-xs ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-base flex items-center gap-2">
              <PieChart className="w-5 h-5 text-[#E1261C]" />
              <span>Distribuição de Siglas e Tipos de Escala</span>
            </h3>
            <span className="text-xs font-bold text-[#6B7280] dark:text-neutral-400 tabular-nums">
              {stats.scheduledDaysCount > 0 ? `${stats.scheduledDaysCount} dias com escala` : `${filteredDates.length} dias no período`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {OFFICIAL_LEGEND_ITEMS.map(item => {
              const count = stats.shiftTypeCounts[item.type] || 0;
              const percentage = stats.totalCells > 0 ? Math.round((count / stats.totalCells) * 100) : 0;
              return (
                <div
                  key={item.type}
                  className={`p-3.5 rounded-xl border flex flex-col justify-between ${
                    darkMode ? 'bg-[#262626] border-[#3A3A3A]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`px-2 py-0.5 rounded-md text-xs font-black border ${item.badgeClass}`}>
                      {item.shortLabel}
                    </span>
                    <span className="text-xs font-bold text-[#6B7280] dark:text-neutral-400 tabular-nums">
                      {percentage}%
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold truncate" title={item.label}>{item.label}</h4>
                    <p className="text-lg font-black mt-0.5 text-[#1F2937] dark:text-white tabular-nums">
                      {count} <span className="text-[10px] font-normal text-[#6B7280] dark:text-neutral-400">vezes</span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 3: DDD Breakdown */}
        <div
          className={`p-6 rounded-2xl border shadow-xs flex flex-col justify-between ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div>
            <h3 className="font-bold text-base flex items-center gap-2 mb-5">
              <MapPin className="w-5 h-5 text-[#E1261C]" />
              <span>Colaboradores por DDD</span>
            </h3>

            <div className="space-y-3.5">
              {Object.keys(stats.dddCounts).length === 0 ? (
                <div className="py-6 text-center text-xs text-[#6B7280] dark:text-neutral-400">
                  Nenhum colaborador cadastrado na equipe selecionada.
                </div>
              ) : (
                Object.keys(stats.dddCounts)
                  .map(Number)
                  .sort((a, b) => a - b)
                  .map(ddd => {
                    const count = stats.dddCounts[ddd] || 0;
                    const info = getDddInfo(ddd);
                    const percentage = activeTechs.length > 0 ? Math.round((count / activeTechs.length) * 100) : 0;
                    return (
                      <div
                        key={ddd}
                        className={`p-3.5 rounded-xl border ${
                          darkMode ? 'bg-[#262626] border-[#3A3A3A]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#E1261C] text-white tabular-nums">
                            DDD {ddd}
                          </span>
                          <span className="text-xs font-bold tabular-nums">
                            {count} colaboradores ({percentage}%)
                          </span>
                        </div>
                        <p className="text-[11px] truncate text-[#6B7280] dark:text-neutral-400">
                          {info.region}
                        </p>
                        <div className={`w-full h-1.5 rounded-full mt-2 overflow-hidden ${darkMode ? 'bg-[#3A3A3A]' : 'bg-[#E5E7EB]'}`}>
                          <div className="h-full bg-[#E1261C] rounded-full" style={{ width: `${percentage}%` }} />
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>

          <div
            className={`mt-5 p-3.5 rounded-xl border text-xs ${
              darkMode ? 'bg-[#262626] border-[#3A3A3A] text-neutral-300' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
            }`}
          >
            <span className="font-bold block mb-0.5 text-[#E1261C] dark:text-red-400">Escopo da Análise:</span>
            {scopeTitle || 'Indicadores consolidados exclusivamente para a equipe ativa.'}
          </div>
        </div>
      </div>

      {/* Resumo por Supervisor / Equipe (quando há múltiplos supervisores no escopo) */}
      {supervisorBreakdown.length > 0 && (
        <div
          className={`p-6 rounded-2xl border shadow-xs ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Users className="w-5 h-5 text-[#E1261C]" />
              <span>Efetivo por Supervisor / Equipe ({selectedDay.split('-').reverse().join('/')})</span>
            </h3>
            <span className="text-xs font-bold text-[#6B7280] dark:text-neutral-400 tabular-nums">
              {supervisorBreakdown.length} equipe(s) no seu escopo
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {supervisorBreakdown.map(sup => {
              const pct = sup.total > 0 ? Math.round((sup.workingToday / sup.total) * 100) : 0;
              return (
                <div
                  key={sup.name}
                  className={`p-3.5 rounded-xl border ${
                    darkMode ? 'bg-[#262626] border-[#3A3A3A]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-extrabold text-xs truncate" title={sup.name}>
                      {sup.name}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#3A3A3A] tabular-nums shrink-0">
                      {sup.total} colab.
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-neutral-400 tabular-nums">
                    <span>Trabalhando: <strong className="text-[#166534] dark:text-emerald-400">{sup.workingToday}</strong></span>
                    <span>Folga/Ausente: <strong className="text-[#1F2937] dark:text-neutral-200">{sup.offToday}</strong></span>
                    <span className="font-bold">{pct}%</span>
                  </div>
                  <div className={`w-full h-1.5 rounded-full mt-2 overflow-hidden ${darkMode ? 'bg-[#3A3A3A]' : 'bg-[#E5E7EB]'}`}>
                    <div className="h-full bg-[#166534] dark:bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Daily Analysis Grid */}
      <div
        className={`p-6 rounded-2xl border shadow-xs ${
          darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
        }`}
      >
        <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#166534] dark:text-emerald-400" />
            <span>Análise Diária de Efetivo Trabalhando (Regional SPI)</span>
          </h3>
          <span className="text-xs font-bold text-[#6B7280] dark:text-neutral-400 tabular-nums">
            Total: {scheduledDatesForDailyGrid.length} dias exibidos
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3 max-h-[420px] overflow-y-auto pr-1">
          {scheduledDatesForDailyGrid.map(dateStr => {
            const workingCount = stats.dailyWorkingCounts[dateStr] || 0;
            const scheduledTotal = activeTechs.filter(t => Boolean(schedules[t.id]?.days?.[dateStr]?.shift)).length;
            const offCount = Math.max(0, scheduledTotal - workingCount);
            const ratio = activeTechs.length > 0 ? Math.round((workingCount / activeTechs.length) * 100) : 0;
            const isWeekend = (() => {
              try {
                const [y, m, d] = dateStr.split('-');
                const dt = new Date(Number(y), Number(m) - 1, Number(d));
                const day = dt.getDay();
                return day === 0 || day === 6;
              } catch {
                return false;
              }
            })();

            return (
              <div
                key={dateStr}
                className={`p-3 rounded-xl border flex flex-col justify-between ${
                  darkMode
                    ? isWeekend ? 'bg-amber-950/20 border-amber-900/60' : 'bg-[#262626] border-[#3A3A3A]'
                    : isWeekend ? 'bg-amber-50/70 border-amber-200' : 'bg-[#F4F5F7] border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-center justify-between mb-2 gap-1">
                  <span className="text-xs font-bold tabular-nums">{formatDateLabel(dateStr)}</span>
                  {isWeekend && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-black">
                      FDS
                    </span>
                  )}
                </div>

                <div className="space-y-1 my-1 tabular-nums">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#6B7280] dark:text-neutral-400">Trabalhando:</span>
                    <strong className="text-[#166534] dark:text-emerald-400">{workingCount}</strong>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#6B7280] dark:text-neutral-400">Folga/Ausente:</span>
                    <strong className="text-[#4B5563] dark:text-neutral-300">{offCount}</strong>
                  </div>
                </div>

                <div className={`w-full h-1.5 rounded-full mt-2 overflow-hidden ${darkMode ? 'bg-[#3A3A3A]' : 'bg-[#E5E7EB]'}`}>
                  <div
                    className={`h-full rounded-full ${ratio >= 60 ? 'bg-[#166534] dark:bg-emerald-500' : 'bg-[#E1261C]'}`}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
