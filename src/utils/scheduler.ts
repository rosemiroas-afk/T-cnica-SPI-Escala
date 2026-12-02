import {
  Technician,
  TechnicianSchedule,
  OffRequest,
  GeneratorOptions,
  ShiftType
} from '../types';
import { extractWeekends, parseDateKey } from './dateUtils';
import { MASTER_PATTERN_5X2, resolvePatternKey, getShiftFromMasterPattern } from './masterPattern5x2';
import { isOffShift, isWorkingShift } from './validator';

const PROTECTED_ABSENCE_SHIFTS = new Set<string>([
  'FR', 'FE', 'LP', 'LIC', 'LI', 'A', 'AT', 'TR', 'FN', 'FM', 'FB', 'FP'
]);

function isPreservedAbsence(day?: { shift?: string; manualOverride?: boolean; isOffRequestFulfilled?: boolean }): boolean {
  if (!day || !day.shift) return false;
  if (PROTECTED_ABSENCE_SHIFTS.has(day.shift)) return true;
  if (day.isOffRequestFulfilled && isOffShift(day.shift)) return true;
  return false;
}

/**
 * Garante o mínimo absoluto de 8 folgas por mês em meses completos (>= 20 dias).
 * Localiza a maior sequência de TB e converte um dia de meio de semana
 * (prioridade: Quarta 3, Quinta 4, Sexta 5, Terça 2, evitando colisão em equipes pequenas) para FG.
 */
export function ensureMinMonthlyOffs(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const monthGroups: Record<string, string[]> = {};
  for (const d of dates) {
    const ym = d.substring(0, 7);
    if (!monthGroups[ym]) monthGroups[ym] = [];
    monthGroups[ym].push(d);
  }

  const midweekPriority = [3, 4, 5, 2, 1]; // Quarta, Quinta, Sexta, Terça, Segunda
  const countOtherOffs = (d: string, excludeTechId: string): number => {
    let offs = 0;
    for (const t of activeTechs) {
      if (t.id === excludeTechId) continue;
      if (isOffShift(result[t.id]?.days[d]?.shift)) offs++;
    }
    return offs;
  };

  for (const [, monthDates] of Object.entries(monthGroups)) {
    if (monthDates.length < 20) continue;

    for (const tech of activeTechs) {
      const techSched = result[tech.id];
      if (!techSched) continue;

      let offCount = 0;
      for (const d of monthDates) {
        if (isOffShift(techSched.days[d]?.shift)) {
          offCount++;
        }
      }

      while (offCount < 8) {
        let maxStreak = 0;
        let currentStreak = 0;
        let streakEndIdx = -1;

        for (let i = 0; i < monthDates.length; i++) {
          const d = monthDates[i];
          const s = techSched.days[d]?.shift;
          if (isWorkingShift(s)) {
            currentStreak++;
            if (currentStreak > maxStreak) {
              maxStreak = currentStreak;
              streakEndIdx = i;
            }
          } else {
            currentStreak = 0;
          }
        }

        const isProtectedDay = (d: string) => {
          const s = techSched.days[d]?.shift;
          return s === 'FD' || (s ? PROTECTED_ABSENCE_SHIFTS.has(s) : false);
        };

        if (maxStreak === 0 || streakEndIdx === -1) {
          const anyTbDate =
            monthDates.find(d => isWorkingShift(techSched.days[d]?.shift) && !isProtectedDay(d) && countOtherOffs(d, tech.id) === 0) ||
            monthDates.find(d => isWorkingShift(techSched.days[d]?.shift) && !isProtectedDay(d));
          if (anyTbDate) {
            techSched.days[anyTbDate] = {
              date: anyTbDate,
              shift: 'FG',
              notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
            };
            offCount++;
            continue;
          }
          break;
        }

        const streakStartIdx = Math.max(0, streakEndIdx - maxStreak + 1);
        let chosenDate: string | null = null;

        // Em equipes pequenas, prioriza dias da semana sem nenhuma outra folga simultânea
        for (const targetDow of midweekPriority) {
          for (let j = streakEndIdx; j >= streakStartIdx; j--) {
            const checkD = monthDates[j];
            if (
              parseDateKey(checkD).getDay() === targetDow &&
              isWorkingShift(techSched.days[checkD]?.shift) &&
              !isProtectedDay(checkD) &&
              countOtherOffs(checkD, tech.id) === 0
            ) {
              chosenDate = checkD;
              break;
            }
          }
          if (chosenDate) break;
        }

        if (!chosenDate) {
          for (const targetDow of midweekPriority) {
            for (let j = streakEndIdx; j >= streakStartIdx; j--) {
              const checkD = monthDates[j];
              if (parseDateKey(checkD).getDay() === targetDow && isWorkingShift(techSched.days[checkD]?.shift) && !isProtectedDay(checkD)) {
                chosenDate = checkD;
                break;
              }
            }
            if (chosenDate) break;
          }
        }

        if (!chosenDate) {
          chosenDate = monthDates[streakEndIdx];
        }

        if (!isProtectedDay(chosenDate)) {
          techSched.days[chosenDate] = {
            date: chosenDate,
            shift: 'FG',
            notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
          };
          offCount++;
        } else {
          break;
        }
      }

      let finalOffs = monthDates.filter(d => isOffShift(techSched.days[d]?.shift)).length;
      if (finalOffs < 8) {
        for (const d of monthDates) {
          if (finalOffs >= 8) break;
          if (isWorkingShift(techSched.days[d]?.shift) && countOtherOffs(d, tech.id) === 0) {
            techSched.days[d] = {
              date: d,
              shift: 'FG',
              notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
            };
            finalOffs++;
          }
        }
        for (const d of monthDates) {
          if (finalOffs >= 8) break;
          if (isWorkingShift(techSched.days[d]?.shift)) {
            techSched.days[d] = {
              date: d,
              shift: 'FG',
              notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
            };
            finalOffs++;
          }
        }
      }
    }
  }
}

/**
 * Trava horizontal absoluta de dias consecutivos trabalhados (padrão <= 5 dias seguidos):
 * Percorre todas as datas em ordem cronológica por colaborador mantendo consecutiveTB.
 * Apenas TB (e alias legado T) conta como dia trabalhado; todas as demais siglas zeram o contador.
 * Sempre que consecutiveTB > maxConsecutive (padrão 5, ou seja >= 6), quebra a sequência
 * convertendo um dia útil da janela (preferindo meio da sequência e dia sem outra folga) para FG/FC.
 */
export function enforceMax6ConsecutiveTB(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[],
  maxConsecutive: number = 5,
  breakShift: ShiftType = 'FG'
): void {
  const sortedDates = [...dates].sort();
  const limit = Math.max(1, Math.min(5, maxConsecutive));

  const countOtherOffsOnDate = (d: string, excludeTechId: string): number => {
    let offs = 0;
    for (const t of activeTechs) {
      if (t.id === excludeTechId) continue;
      if (isOffShift(result[t.id]?.days[d]?.shift)) offs++;
    }
    return offs;
  };

  for (const tech of activeTechs) {
    const techSched = result[tech.id];
    if (!techSched) continue;

    let consecutiveTB = 0;
    for (let i = 0; i < sortedDates.length; i++) {
      const d = sortedDates[i];
      const dayEntry = techSched.days[d];
      const s = dayEntry?.shift;

      if (s === 'TB' || s === 'T') {
        consecutiveTB++;
        if (consecutiveTB > limit) {
          const windowStart = Math.max(0, i - limit);
          // Ordena os índices candidatos [windowStart .. i] priorizando o meio da sequência
          const midOffset = Math.floor(limit / 2);
          const candidateIndices: number[] = [];
          for (let j = windowStart; j <= i; j++) {
            candidateIndices.push(j);
          }
          candidateIndices.sort((a, b) => {
            const distA = Math.abs((i - a) - midOffset);
            const distB = Math.abs((i - b) - midOffset);
            return distA - distB;
          });

          let chosenIdx = i;
          let bestScore = Infinity;

          for (const j of candidateIndices) {
            const candDate = sortedDates[j];
            const candDay = techSched.days[candDate];
            const candShift = candDay?.shift;
            if (!(candShift === 'TB' || candShift === 'T')) continue;
            if (candDay?.isOffRequestFulfilled) continue;

            const dow = parseDateKey(candDate).getDay();
            const isWeekday = dow >= 1 && dow <= 5;
            const otherOffs = countOtherOffsOnDate(candDate, tech.id);

            // Penaliza fortemente fim de semana para não desbalancear 60/40 ou 70/30, e penaliza colisão com outras folgas
            const score = (isWeekday ? 0 : 1000) + otherOffs * 10 + Math.abs((i - j) - midOffset);
            if (score < bestScore) {
              bestScore = score;
              chosenIdx = j;
            }
          }

          const targetDate = sortedDates[chosenIdx];
          techSched.days[targetDate] = {
            date: targetDate,
            shift: breakShift,
            notes: `${breakShift === 'FC' ? 'Folga Compensada' : 'Folga Geral'} (Limite <= ${limit} dias seguidos)`,
            manualOverride: false
          };

          consecutiveTB = i - chosenIdx;
        }
      } else {
        consecutiveTB = 0;
      }
    }
  }
}

function getMondayKey(dateStr: string): string {
  const dt = parseDateKey(dateStr);
  const offsetFromMon = (dt.getDay() + 6) % 7; // 0 = Seg ... 6 = Dom
  const mon = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - offsetFromMon, 12, 0, 0);
  const y = mon.getFullYear();
  const m = String(mon.getMonth() + 1).padStart(2, '0');
  const day = String(mon.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Generate schedule supporting 5x2 (SPI 1/3, 2/3, 3/3 com 1–2 FD/mês para todos),
 * 6x1, distribuição de fim de semana 60%/40% ou 70%/30% (Sáb/Dom) e trava máxima <= 5 dias seguidos.
 */
export function generateSchedule(
  technicians: Technician[],
  dates: string[],
  offRequests: OffRequest[] = [],
  options: GeneratorOptions,
  existingSchedules: Record<string, TechnicianSchedule> = {}
): Record<string, TechnicianSchedule> {
  const activeTechs = technicians.filter(t => t.active !== false);
  const result: Record<string, TechnicianSchedule> = {};
  const sortedDates = [...dates].sort();
  const weekends = extractWeekends(sortedDates);
  const is5x2 = options.regime === '5x2';
  const satWorkRatio = options.weekendSplitRatio === '70_30' ? 0.70 : 0.60;
  const maxConsecutive = Math.min(options.maxConsecutiveWorkDays ?? 5, 5);

  // 1. Initialize EVERY day as 'TB' (preserving existing leaves/approved absences).
  for (const tech of activeTechs) {
    const prevDays = existingSchedules[tech.id]?.days || {};
    result[tech.id] = {
      technicianId: tech.id,
      days: {}
    };
    for (const d of sortedDates) {
      const prevDay = prevDays[d];
      if (isPreservedAbsence(prevDay)) {
        result[tech.id].days[d] = { ...prevDay, date: d };
      } else {
        result[tech.id].days[d] = {
          date: d,
          shift: 'TB',
          manualOverride: false
        };
      }
    }
  }

  if (sortedDates.length === 0 || activeTechs.length === 0) return result;

  if (is5x2) {
    // =========================================================================
    // REGIME 5x2 SPI:
    // - Considera APENAS os colaboradores visíveis/filtrados na lista atual.
    // - Se "Distribuir por Região (DDD)" estiver marcado, ordena a lista única por DDD
    //   antes de aplicar index % 3 (sem sub-listas que reiniciam contador em 0).
    // - Garante 1 a 2 FDS Duplados (FD = Sáb+Dom) no mês para TODOS os grupos (1/3, 2/3, 3/3).
    // - Aplica divisão Sábado/Domingo 60%/40% ou 70%/30% nos finais de semana e <= 5 dias seguidos.
    // =========================================================================
    const orderedTechs = options.balanceDDDCoverage
      ? [...activeTechs].sort((a, b) => (Number(a.ddd) - Number(b.ddd)) || a.name.localeCompare(b.name, 'pt-BR'))
      : [...activeTechs].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const groupByTechId = new Map<string, 0 | 1 | 2>();
    orderedTechs.forEach((tech, idx) => {
      groupByTechId.set(tech.id, (idx % 3) as 0 | 1 | 2);
    });

    const consecutiveWeekends = options.consecutiveWeekendsCount5x2 ?? 2;

    // Agrupa datas por mês (YYYY-MM) para garantir 1–2 FDs dentro do próprio mês para todos
    const datesByMonth: Record<string, string[]> = {};
    for (const d of sortedDates) {
      const ym = d.slice(0, 7);
      if (!datesByMonth[ym]) datesByMonth[ym] = [];
      datesByMonth[ym].push(d);
    }

    for (const monthDates of Object.values(datesByMonth)) {
      const monthWeekends = extractWeekends(monthDates);
      const W = monthWeekends.length;

      // Define qual grupo (0, 1 ou 2) recebe FD em cada fim de semana do mês
      const weekendFdGroup: (0 | 1 | 2)[] = [];
      if (consecutiveWeekends === 1) {
        for (let wk = 0; wk < W; wk++) {
          weekendFdGroup.push((wk % 3) as 0 | 1 | 2);
        }
      } else {
        for (let wk = 0; wk < W; wk++) {
          if (W <= 3) {
            weekendFdGroup.push((wk % 3) as 0 | 1 | 2);
          } else if (W === 4) {
            // Semanas 1-2: Grupo 1 (2 FDs) | Semana 3: Grupo 2 (1 FD) | Semana 4: Grupo 3 (1 FD)
            weekendFdGroup.push(wk < 2 ? 0 : wk === 2 ? 1 : 2);
          } else {
            // Semanas 1-2: Grupo 1 (2 FDs) | Semanas 3-4: Grupo 2 (2 FDs) | Semana 5: Grupo 3 (1 FD)
            weekendFdGroup.push(wk < 2 ? 0 : wk < 4 ? 1 : 2);
          }
        }
      }

      const fdGroupByMondayKey = new Map<string, 0 | 1 | 2>();
      const weekendDayFdGroup = new Map<string, 0 | 1 | 2>();
      monthWeekends.forEach((wk, wkIdx) => {
        const g = weekendFdGroup[wkIdx];
        fdGroupByMondayKey.set(getMondayKey(wk.saturday), g);
        weekendDayFdGroup.set(wk.saturday, g);
        weekendDayFdGroup.set(wk.sunday, g);
      });

      for (const d of monthDates) {
        const dow = parseDateKey(d).getDay();
        const monKey = getMondayKey(d);
        const fdGroup = fdGroupByMondayKey.get(monKey);
        const dayFdGroup = weekendDayFdGroup.get(d);

        for (const tech of orderedTechs) {
          const techSched = result[tech.id];
          if (!techSched || !techSched.days[d]) continue;
          if (isPreservedAbsence(techSched.days[d])) continue;

          const group = groupByTechId.get(tech.id)!;
          const groupLabel = `Colaborador ${group + 1}/3`;
          let shift: ShiftType = 'TB';
          let note = `Dia de Trabalho (${groupLabel})`;

          if (dow === 6 || dow === 0) {
            if (dayFdGroup !== undefined && dayFdGroup === group) {
              shift = 'FD';
              note = `Folga Duplada FDS (${groupLabel})`;
            }
          } else {
            // Segunda (1) a Sexta (5)
            if (fdGroup !== group) {
              let offWeekdays: number[] = [];
              if (fdGroup === 0) {
                offWeekdays = group === 1 ? [2, 4] : [3, 5]; // Ter/Qui vs Qua/Sex
              } else if (fdGroup === 1) {
                offWeekdays = group === 0 ? [2, 4] : [3, 5]; // Ter/Qui vs Qua/Sex
              } else if (fdGroup === 2) {
                offWeekdays = group === 0 ? [2, 4] : [1, 3]; // Ter/Qui vs Seg/Qua (sem colisão)
              } else {
                // Semana parcial sem FDS completo no mês
                offWeekdays = group === 0 ? [2, 4] : group === 1 ? [3, 5] : [1];
              }

              if (offWeekdays.includes(dow)) {
                shift = 'FG';
                note = `Folga Geral Meio de Semana (${groupLabel})`;
              }
            }
          }

          techSched.days[d] = {
            date: d,
            shift,
            notes: note
          };
        }
      }

      // Balanceamento de Final de Semana 60% Sábado / 40% Domingo (ou 70% / 30%) no 5x2
      // Sem nunca remover FD: move 1 FG da semana para Domingo (ou Sábado) nos colaboradores sem FD naquele FDS
      const totalN = orderedTechs.length;
      if (totalN >= 2) {
        const weekdaysByMonday = new Map<string, string[]>();
        for (const d of monthDates) {
          const dow = parseDateKey(d).getDay();
          if (dow >= 1 && dow <= 5) {
            const mk = getMondayKey(d);
            if (!weekdaysByMonday.has(mk)) weekdaysByMonday.set(mk, []);
            weekdaysByMonday.get(mk)!.push(d);
          }
        }

        monthWeekends.forEach((wk, wkIdx) => {
          const nonFdTechs = orderedTechs.filter(t => {
            const satShift = result[t.id]?.days[wk.saturday]?.shift;
            const sunShift = result[t.id]?.days[wk.sunday]?.shift;
            return (
              satShift === 'TB' &&
              sunShift === 'TB' &&
              !isPreservedAbsence(result[t.id]?.days[wk.saturday]) &&
              !isPreservedAbsence(result[t.id]?.days[wk.sunday])
            );
          });

          const M = nonFdTechs.length;
          if (M < 2) return;

          let desiredSunWork = Math.max(1, Math.min(M - 1, Math.round(totalN * (1 - satWorkRatio))));
          let desiredSatWork = Math.max(desiredSunWork + 1, Math.min(M, Math.round(totalN * satWorkRatio)));
          if (desiredSatWork > M) desiredSatWork = M;
          if (desiredSunWork >= desiredSatWork) {
            desiredSunWork = Math.max(1, desiredSatWork - 1);
          }

          const satOffNeeded = Math.max(0, M - desiredSatWork);
          const sunOffNeeded = Math.max(0, M - desiredSunWork);

          const monKey = getMondayKey(wk.saturday);
          const weekDays = weekdaysByMonday.get(monKey) || [];

          const swapOneMidweekFgToWeekend = (tech: Technician, weekendDay: string, label: string) => {
            const techSched = result[tech.id];
            if (!techSched) return;
            const midweekFg = weekDays.find(
              wd => techSched.days[wd]?.shift === 'FG' && !isPreservedAbsence(techSched.days[wd])
            );
            if (midweekFg) {
              techSched.days[midweekFg] = {
                date: midweekFg,
                shift: 'TB',
                notes: `Dia Trabalhado (Revezamento ${label})`
              };
            }
            techSched.days[weekendDay] = {
              date: weekendDay,
              shift: 'FG',
              notes: label
            };
          };

          const startOffset = (wkIdx * Math.max(1, sunOffNeeded)) % M;
          const assignedSet = new Set<string>();

          // Primeiro distribui folgas extras no Domingo (para manter ~30%–40% atuando no Domingo)
          for (let k = 0; k < sunOffNeeded; k++) {
            const tech = nonFdTechs[(startOffset + k) % M];
            assignedSet.add(tech.id);
            swapOneMidweekFgToWeekend(tech, wk.sunday, 'Folga Regular Domingo (Proporção FDS)');
          }

          // Se necessário (ex.: 60/40 quando M > 60%), distribui folgas no Sábado para os restantes
          let satAssigned = 0;
          for (let k = 0; k < M && satAssigned < satOffNeeded; k++) {
            const tech = nonFdTechs[(startOffset + sunOffNeeded + k) % M];
            if (assignedSet.has(tech.id)) continue;
            swapOneMidweekFgToWeekend(tech, wk.saturday, 'Folga Regular Sábado (Proporção FDS)');
            satAssigned++;
          }
        });
      }
    }
  } else {
    // ==========================================
    // REGIME 6x1 LOGIC: Divisão 60%/40% ou 70%/30% Sábado/Domingo + Máx 5 dias seguidos
    // ==========================================
    const ordered6x1 = options.balanceDDDCoverage
      ? [...activeTechs].sort((a, b) => (Number(a.ddd) - Number(b.ddd)) || a.name.localeCompare(b.name, 'pt-BR'))
      : [...activeTechs].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const n = ordered6x1.length;

    for (let wkIdx = 0; wkIdx < weekends.length; wkIdx++) {
      const wk = weekends[wkIdx];

      if (n === 1) {
        const tech = ordered6x1[0];
        const techSched = result[tech.id];
        const isSatWork = wkIdx % 2 === 0;
        if (!isPreservedAbsence(techSched.days[wk.saturday])) {
          techSched.days[wk.saturday] = isSatWork
            ? { date: wk.saturday, shift: 'TB' }
            : { date: wk.saturday, shift: 'FG', notes: 'Folga Regular (Sábado)' };
        }
        if (!isPreservedAbsence(techSched.days[wk.sunday])) {
          techSched.days[wk.sunday] = isSatWork
            ? { date: wk.sunday, shift: 'FG', notes: 'Folga Regular (Domingo)' }
            : { date: wk.sunday, shift: 'TB' };
        }
        continue;
      }

      // Quantidade trabalhando no Domingo (30% ou 40%) vs trabalhando no Sábado (70% ou 60%)
      const sunWorkCount = Math.max(1, Math.min(n - 1, Math.round(n * (1 - satWorkRatio))));
      const block = Math.floor(wkIdx / 2);
      const startOffset = (block * sunWorkCount) % n;
      const sunWorkers = new Set<string>();
      for (let k = 0; k < sunWorkCount; k++) {
        sunWorkers.add(ordered6x1[(startOffset + k) % n].id);
      }

      for (const tech of ordered6x1) {
        const techSched = result[tech.id];
        const worksSunday = sunWorkers.has(tech.id);

        if (worksSunday) {
          // Trabalha Domingo, folga Sábado
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'FG', notes: 'Folga Regular (Sábado)' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'TB' };
          }
        } else {
          // Trabalha Sábado, folga Domingo
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'TB' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'FG', notes: 'Folga Regular (Domingo)' };
          }
        }
      }
    }

    if (options.ensureDoubleWeekend && weekends.length > 0) {
      let globalWkOffset = 0;
      for (const tech of ordered6x1) {
        const techSched = result[tech.id];
        const targetWkIdx = globalWkOffset % weekends.length;
        globalWkOffset++;

        const wk = weekends[targetWkIdx];
        if (wk) {
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'FD', notes: 'Fim de Semana Duplado' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'FD', notes: 'Fim de Semana Duplado' };
          }
        }
      }
    }
  }

  // Process APPROVED Off Requests (aprovado / atendido)
  if (options.prioritizeOffRequests && offRequests.length > 0) {
    for (const req of offRequests) {
      if (req.status !== 'atendido' && req.status !== 'aprovado') continue;

      const techSched = result[req.technicianId];
      if (!techSched || !techSched.days[req.date]) continue;

      if (PROTECTED_ABSENCE_SHIFTS.has(techSched.days[req.date].shift)) {
        continue;
      }

      const reqDate = req.date;
      const dObj = parseDateKey(reqDate);
      const dow = dObj.getDay();

      const shiftType: ShiftType = (dow === 0 || dow === 6) ? 'FG' : 'FC';

      techSched.days[reqDate] = {
        date: reqDate,
        shift: shiftType,
        notes: req.notes.join(' | '),
        isOffRequestFulfilled: true
      };
    }
  }

  if (is5x2) {
    // Travas obrigatórias pós-padrão e pós-pedidos
    ensureMinMonthlyOffs(result, sortedDates, activeTechs);
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs, maxConsecutive, 'FG');

    // Cobertura proporcional dinâmica respeitando Sábado/Domingo + reexecução final <= 5 dias seguidos
    enforce5x2CoverageRules(result, sortedDates, activeTechs, options.weekendSplitRatio, maxConsecutive);
  } else {
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs, maxConsecutive, 'FC');
  }

  return result;
}

/**
 * REGRAS DE COBERTURA PROPORCIONAL DA ESCALA 5x2:
 * - Dias úteis: Math.floor(totalVisivel * 0.66).
 * - Sábado e Domingo: respeita a divisão configurada (60/40 ou 70/30) para não desmanchar folgas de domingo.
 * - FD é 100% INTOCÁVEL (nunca converter FD em TB ou FG).
 * - Ao final: garante mínimo de 8 folgas/mês e trava horizontal máxima <= 5 dias trabalhados seguidos.
 */
export function enforce5x2CoverageRules(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[],
  weekendSplitRatio: '60_40' | '70_30' = '60_40',
  maxConsecutive: number = 5
): void {
  const totalVisivel = activeTechs.length;
  if (totalVisivel === 0) return;

  const sortedDates = [...dates].sort();
  const satRatio = weekendSplitRatio === '70_30' ? 0.70 : 0.60;

  // Garante proporção mínima de atuação diária respeitando Sábado (60–70%) e Domingo (30–40%)
  // REGRA ESTRITA: FD é 100% INTOCÁVEL (nunca converter FD em TB ou FG)
  for (const d of sortedDates) {
    const dow = parseDateKey(d).getDay();
    let minWorkingDynamic: number;
    if (dow === 6) {
      minWorkingDynamic = Math.min(totalVisivel, Math.max(totalVisivel >= 2 ? 1 : 0, Math.floor(totalVisivel * (satRatio - 0.05))));
    } else if (dow === 0) {
      minWorkingDynamic = Math.min(totalVisivel, Math.max(totalVisivel >= 2 ? 1 : 0, Math.floor(totalVisivel * ((1 - satRatio) - 0.05))));
    } else {
      minWorkingDynamic = Math.floor(totalVisivel * 0.66);
    }
    const maxOffDynamic = Math.max(1, totalVisivel - minWorkingDynamic);

    const workingTechs = activeTechs.filter(t => isWorkingShift(result[t.id]?.days[d]?.shift));
    const offTechs = activeTechs.filter(t => isOffShift(result[t.id]?.days[d]?.shift));

    if (workingTechs.length < minWorkingDynamic) {
      let needed = minWorkingDynamic - workingTechs.length;
      for (const tech of offTechs) {
        if (needed <= 0) break;
        const techSched = result[tech.id];
        const day = techSched?.days[d];
        if (!day || day.shift === 'FD' || PROTECTED_ABSENCE_SHIFTS.has(day.shift) || day.isOffRequestFulfilled) {
          continue;
        }
        if (day.shift === 'FG') {
          techSched.days[d] = {
            date: d,
            shift: 'TB',
            notes: 'Atuação Proporcional 5x2 (Cobertura Mínima Dinâmica)'
          };
          needed--;
        }
      }
    } else if (offTechs.length > maxOffDynamic) {
      let excess = offTechs.length - maxOffDynamic;
      for (const tech of offTechs) {
        if (excess <= 0) break;
        const techSched = result[tech.id];
        const day = techSched?.days[d];
        if (!day || day.shift === 'FD' || PROTECTED_ABSENCE_SHIFTS.has(day.shift) || day.isOffRequestFulfilled) {
          continue;
        }
        if (day.shift === 'FG') {
          techSched.days[d] = {
            date: d,
            shift: 'TB',
            notes: 'Dia Trabalhado (Diluição Proporcional de Folgas 5x2)'
          };
          excess--;
        }
      }
    }
  }

  // Reexecução obrigatória ao final da cobertura: mínimo 8 folgas/mês e trava <= 5 dias seguidos
  ensureMinMonthlyOffs(result, sortedDates, activeTechs);
  enforceMax6ConsecutiveTB(result, sortedDates, activeTechs, Math.min(maxConsecutive, 5), 'FG');
}




