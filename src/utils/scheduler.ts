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
 * Trava horizontal absoluta anti-7 dias seguidos (CLT):
 * Percorre todas as datas em ordem cronológica por colaborador mantendo consecutiveTB.
 * Apenas TB (e alias legado T) conta como dia trabalhado; todas as demais siglas zeram o contador.
 * Sempre que consecutiveTB >= 7, quebra a sequência convertendo um dia útil da janela (preferindo dia sem outra folga) para FG.
 */
export function enforceMax6ConsecutiveTB(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const sortedDates = [...dates].sort();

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
        if (consecutiveTB >= 7) {
          let chosenIdx = i;
          let foundCollisionFree = false;

          // Prioriza dia útil (Seg-Sex) na sequência recente onde ninguém mais esteja de folga
          for (let j = i; j >= Math.max(0, i - 5); j--) {
            const candDate = sortedDates[j];
            const candShift = techSched.days[candDate]?.shift;
            const dow = parseDateKey(candDate).getDay();
            if (
              (candShift === 'TB' || candShift === 'T') &&
              dow >= 1 &&
              dow <= 5 &&
              countOtherOffsOnDate(candDate, tech.id) === 0
            ) {
              chosenIdx = j;
              foundCollisionFree = true;
              break;
            }
          }

          if (!foundCollisionFree) {
            for (let j = i; j >= Math.max(0, i - 5); j--) {
              const candDate = sortedDates[j];
              const candShift = techSched.days[candDate]?.shift;
              const dow = parseDateKey(candDate).getDay();
              if ((candShift === 'TB' || candShift === 'T') && dow >= 1 && dow <= 5) {
                chosenIdx = j;
                break;
              }
            }
          }

          const targetDate = sortedDates[chosenIdx];
          techSched.days[targetDate] = {
            date: targetDate,
            shift: 'FG',
            notes: 'Folga Geral (Prevenção Trava CLT 7 dias seguidos)',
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
 * Generate schedule supporting 5x2 (SPI 1/3, 2/3, 3/3 com 1–2 FD/mês para todos e zero colisão em equipes pequenas) and 6x1 regimes.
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
    // - Em equipes pequenas (2 ou 3 colaboradores), nunca coloca dois no mesmo dia de folga.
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
    }
  } else {
    // ==========================================
    // REGIME 6x1 LOGIC: 6 Dias Trabalhados / 1 Folga Semanal
    // ==========================================
    const dddGroups: Record<number, Technician[]> = {};
    for (const tech of activeTechs) {
      if (!dddGroups[tech.ddd]) dddGroups[tech.ddd] = [];
      dddGroups[tech.ddd].push(tech);
    }

    const techGroups: Record<string, number> = {}; // techId -> 1 or 2
    for (const dddStr of Object.keys(dddGroups)) {
      const techs = dddGroups[Number(dddStr)];
      const group1Count = Math.ceil(techs.length / 2);

      for (let i = 0; i < techs.length; i++) {
        techGroups[techs[i].id] = i < group1Count ? 1 : 2;
      }
    }

    for (const tech of activeTechs) {
      const techSched = result[tech.id];
      const group = techGroups[tech.id];

      for (let wkIdx = 0; wkIdx < weekends.length; wkIdx++) {
        const wk = weekends[wkIdx];
        const block = Math.floor(wkIdx / 3);
        const isPatternA = (block % 2 === 0) ? (group === 1) : (group === 2);

        if (isPatternA) {
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'FG', notes: 'Folga Regular (Sábado)' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'TB' };
          }
        } else {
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
      for (const tech of activeTechs) {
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

    // Prevenção de 7 dias seguidos no 6x1 com FC entre Segunda e Quinta
    for (const tech of activeTechs) {
      const techSched = result[tech.id];
      let consecutiveWork = 0;

      for (let i = 0; i < sortedDates.length; i++) {
        const d = sortedDates[i];
        const shift = techSched.days[d].shift;

        if (shift === 'TB' || shift === 'T') {
          consecutiveWork++;
        } else {
          consecutiveWork = 0;
        }

        if (consecutiveWork >= 7) {
          let placedFC = false;
          for (let j = i; j >= Math.max(0, i - 6); j--) {
            const checkDate = sortedDates[j];
            const dow = parseDateKey(checkDate).getDay();
            if (dow >= 1 && dow <= 4 && (techSched.days[checkDate].shift === 'TB' || techSched.days[checkDate].shift === 'T')) {
              techSched.days[checkDate] = {
                date: checkDate,
                shift: 'FC',
                notes: 'Folga Compensada (Prevenção 7 dias)'
              };
              placedFC = true;
              consecutiveWork = i - j;
              break;
            }
          }

          if (!placedFC) {
            for (let j = i + 1; j < sortedDates.length; j++) {
              const checkDate = sortedDates[j];
              const dow = parseDateKey(checkDate).getDay();
              if (dow >= 1 && dow <= 4 && !isPreservedAbsence(techSched.days[checkDate])) {
                techSched.days[checkDate] = {
                  date: checkDate,
                  shift: 'FC',
                  notes: 'Folga Compensada (Prevenção 7 dias)'
                };
                break;
              }
            }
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
    // Travas CLT obrigatórias pós-padrão e pós-pedidos
    ensureMinMonthlyOffs(result, sortedDates, activeTechs);
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);

    // Cobertura proporcional dinâmica + reexecução final de mínimo 8 folgas e trava 7 dias
    enforce5x2CoverageRules(result, sortedDates, activeTechs);
  } else {
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);
  }

  return result;
}

/**
 * REGRAS DE COBERTURA PROPORCIONAL DA ESCALA 5x2:
 * - Substitui travas numéricas fixas por proporção dinâmica (Math.floor(totalVisivel * 0.66)),
 *   preservando equipes pequenas (ex: 2 ou 3 colaboradores) sem zerar FDs nem gerar folgas simultâneas.
 * - Ao final: garante mínimo de 8 folgas/mês e trava horizontal anti-7 dias seguidos (máximo 6 TB).
 */
export function enforce5x2CoverageRules(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const totalVisivel = activeTechs.length;
  if (totalVisivel === 0) return;

  const sortedDates = [...dates].sort();
  const minWorkingDynamic = Math.floor(totalVisivel * 0.66);
  const maxOffDynamic = Math.max(1, totalVisivel - minWorkingDynamic);

  // Garante proporção mínima de atuação diária (Math.floor(totalVisivel * 0.66))
  // REGRA ESTRITA: FD é 100% INTOCÁVEL (nunca converter FD em TB ou FG)
  for (const d of sortedDates) {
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

  // Reexecução obrigatória ao final da cobertura: mínimo 8 folgas/mês e trava anti-7 dias seguidos
  ensureMinMonthlyOffs(result, sortedDates, activeTechs);
  enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);
}



