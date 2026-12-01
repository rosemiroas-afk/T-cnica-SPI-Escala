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
  if ((day.manualOverride || day.isOffRequestFulfilled) && isOffShift(day.shift)) return true;
  return false;
}

/**
 * Garante o mínimo absoluto de 8 folgas por mês em meses completos (>= 20 dias).
 * Localiza a maior sequência de TB e converte um dia de meio de semana
 * (prioridade: Quarta 3, Quinta 4, Sexta 5, Terça 2) para FG.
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

  const midweekPriority = [3, 4, 5, 2]; // Quarta, Quinta, Sexta, Terça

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

        if (maxStreak === 0 || streakEndIdx === -1) {
          const anyTbDate = monthDates.find(d => isWorkingShift(techSched.days[d]?.shift));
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

        for (const targetDow of midweekPriority) {
          for (let j = streakEndIdx; j >= streakStartIdx; j--) {
            const checkD = monthDates[j];
            if (parseDateKey(checkD).getDay() === targetDow && isWorkingShift(techSched.days[checkD]?.shift)) {
              chosenDate = checkD;
              break;
            }
          }
          if (chosenDate) break;
        }

        if (!chosenDate) {
          chosenDate = monthDates[streakEndIdx];
        }

        techSched.days[chosenDate] = {
          date: chosenDate,
          shift: 'FG',
          notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
        };
        offCount++;
      }

      let finalOffs = monthDates.filter(d => isOffShift(techSched.days[d]?.shift)).length;
      if (finalOffs < 8) {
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
 * Sempre que consecutiveTB >= 7, força o 7º dia para FG e zera o contador.
 */
export function enforceMax6ConsecutiveTB(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const sortedDates = [...dates].sort();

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
          techSched.days[d] = {
            date: d,
            shift: 'FG',
            notes: 'Folga Geral (Prevenção Trava CLT 7 dias seguidos)',
            manualOverride: false
          };
          consecutiveTB = 0;
        }
      } else {
        consecutiveTB = 0;
      }
    }
  }
}

/**
 * Generate schedule supporting 5x2 (SPI 1/3, 2/3, 3/3) and 6x1 regimes:
 * - 5x2: 3-week cyclic pattern anchored at 2026-11-30, DDD 1/3 split, preserves leaves/requests, CLT locks.
 * - 6x1: Half-team split per DDD, 3-week Sat/Sun rotation, guaranteed FD, FC anti-7-days.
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

  if (sortedDates.length === 0) return result;

  // Group technicians by DDD
  const dddGroups: Record<number, Technician[]> = {};
  for (const tech of activeTechs) {
    if (!dddGroups[tech.ddd]) dddGroups[tech.ddd] = [];
    dddGroups[tech.ddd].push(tech);
  }

  // 2. Determine Subgroups for each DDD (6x1 half split)
  const techGroups: Record<string, number> = {}; // techId -> 1 or 2
  for (const dddStr of Object.keys(dddGroups)) {
    const techs = dddGroups[Number(dddStr)];
    const group1Count = Math.ceil(techs.length / 2);

    for (let i = 0; i < techs.length; i++) {
      techGroups[techs[i].id] = i < group1Count ? 1 : 2;
    }
  }

  if (is5x2) {
    // =========================================================================
    // REGIME 5x2 SPI: DIVISÃO 1/3, 2/3 E 3/3 POR REGIÃO/DDD
    // =========================================================================
    const grupo1Techs: Technician[] = [];
    const grupo2Techs: Technician[] = [];
    const grupo3Techs: Technician[] = [];

    for (const dddStr of Object.keys(dddGroups).sort((a, b) => Number(a) - Number(b))) {
      const dddTechs = [...dddGroups[Number(dddStr)]].sort((a, b) => a.name.localeCompare(b.name));
      const n = dddTechs.length;
      const base = Math.floor(n / 3);
      const rem = n % 3;

      const c1 = base + (rem >= 1 ? 1 : 0);
      const c2 = base + (rem === 2 ? 1 : 0);

      grupo1Techs.push(...dddTechs.slice(0, c1));
      grupo2Techs.push(...dddTechs.slice(c1, c1 + c2));
      grupo3Techs.push(...dddTechs.slice(c1 + c2));
    }

    const grupo1Ids = new Set(grupo1Techs.map(t => t.id));
    const grupo2Ids = new Set(grupo2Techs.map(t => t.id));

    for (const d of sortedDates) {
      for (const tech of activeTechs) {
        const techSched = result[tech.id];
        if (!techSched || !techSched.days[d]) continue;

        // Preservar ausências já lançadas (férias, licenças, atestados, folgas manuais/aprovadas)
        if (isPreservedAbsence(techSched.days[d])) {
          continue;
        }

        let groupKey: 'grupo1' | 'grupo2' | 'grupo3';
        let groupLabel = '';

        if (grupo1Ids.has(tech.id)) {
          groupKey = 'grupo1';
          groupLabel = 'Colaborador 1/3';
        } else if (grupo2Ids.has(tech.id)) {
          groupKey = 'grupo2';
          groupLabel = 'Colaborador 2/3';
        } else {
          groupKey = 'grupo3';
          groupLabel = 'Colaborador 3/3';
        }

        const shift = getShiftFromMasterPattern(d, groupKey);

        const note = shift === 'TB'
          ? `Dia de Trabalho (${groupLabel})`
          : shift === 'FD'
          ? `Folga Duplada Consecutiva (${groupLabel})`
          : `Folga Geral Individual (${groupLabel})`;

        techSched.days[d] = {
          date: d,
          shift,
          notes: note
        };
      }
    }
  } else {
    // ==========================================
    // REGIME 6x1 LOGIC: 6 Dias Trabalhados / 1 Folga Semanal
    // ==========================================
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

    // Cobertura operacional Sáb/Dom/Semana + reexecução final de mínimo 8 folgas e trava 7 dias
    enforce5x2CoverageRules(result, sortedDates, activeTechs);
  } else {
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);
  }

  return result;
}

/**
 * REGRAS RIGOROSAS DE COBERTURA OPERACIONAL DA ESCALA 5x2:
 * 1. Domingos: Mínimo 4 e Máximo 7 colaboradores trabalhando (TB).
 * 2. Sábados: Carga de trabalho no Sábado (TB) DEVE ser superior à do Domingo.
 * 3. Meio de Semana (Seg–Sex): Máximo 7 folgas simultâneas por dia.
 * 4. Ao final: garante mínimo de 8 folgas/mês e trava horizontal anti-7 dias seguidos.
 */
export function enforce5x2CoverageRules(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const sortedDates = [...dates].sort();
  const daysByDate = new Map<string, Date>();
  for (const d of sortedDates) {
    daysByDate.set(d, parseDateKey(d));
  }

  // 1. Regra dos Domingos: Mínimo 4 e Máximo 7 colaboradores trabalhando
  const sundayDates = sortedDates.filter(d => daysByDate.get(d)?.getDay() === 0);
  for (const sunDate of sundayDates) {
    const workingTechs = activeTechs.filter(t => isWorkingShift(result[t.id]?.days[sunDate]?.shift));
    const count = workingTechs.length;

    if (count > 7) {
      let excess = count - 7;
      for (const tech of workingTechs) {
        if (excess <= 0) break;
        const techSched = result[tech.id];
        if (!techSched || !techSched.days[sunDate]) continue;
        const s = techSched.days[sunDate].shift;
        if (s === 'TB' || s === 'T') {
          techSched.days[sunDate] = {
            date: sunDate,
            shift: 'FG',
            notes: 'Folga Regulada Domingo 5x2 (Limite Máximo 7 Atuantes)'
          };
          excess--;
        }
      }
    } else if (count < 4) {
      let needed = 4 - count;
      const offTechs = activeTechs.filter(t => isOffShift(result[t.id]?.days[sunDate]?.shift));
      for (const tech of offTechs) {
        if (needed <= 0) break;
        const techSched = result[tech.id];
        if (!techSched || !techSched.days[sunDate]) continue;
        const day = techSched.days[sunDate];
        if ((day.shift === 'FG' || day.shift === 'FD') && !day.isOffRequestFulfilled && !day.manualOverride) {
          techSched.days[sunDate] = {
            date: sunDate,
            shift: 'TB',
            notes: 'Atuação Regulada Domingo 5x2 (Garantia Mínima 4 Atuantes)'
          };
          needed--;
        }
      }
    }
  }

  // 2. Regra dos Sábados: Carga de trabalho no sábado superior à do domingo
  for (let i = 0; i < sortedDates.length - 1; i++) {
    const satDate = sortedDates[i];
    const sunDate = sortedDates[i + 1];
    if (daysByDate.get(satDate)?.getDay() === 6 && daysByDate.get(sunDate)?.getDay() === 0) {
      const satWorking = activeTechs.filter(t => isWorkingShift(result[t.id]?.days[satDate]?.shift)).length;
      const sunWorking = activeTechs.filter(t => isWorkingShift(result[t.id]?.days[sunDate]?.shift)).length;

      if (satWorking <= sunWorking) {
        let needed = (sunWorking + 3) - satWorking;
        const satOffTechs = activeTechs.filter(t => isOffShift(result[t.id]?.days[satDate]?.shift));
        for (const tech of satOffTechs) {
          if (needed <= 0) break;
          const techSched = result[tech.id];
          if (!techSched || !techSched.days[satDate]) continue;
          const day = techSched.days[satDate];
          if ((day.shift === 'FG' || day.shift === 'FD') && !day.isOffRequestFulfilled && !day.manualOverride) {
            techSched.days[satDate] = {
              date: satDate,
              shift: 'TB',
              notes: 'Atuação Sábado 5x2 (Carga Superior ao Domingo)'
            };
            needed--;
          }
        }
      }
    }
  }

  // 3. Diluição Meio de Semana (Segunda a Sexta): máximo 7 folgas simultâneas
  const weekdayDates = sortedDates.filter(d => {
    const dow = daysByDate.get(d)?.getDay();
    return dow !== undefined && dow >= 1 && dow <= 5;
  });

  for (const wDate of weekdayDates) {
    const offTechs = activeTechs.filter(t => isOffShift(result[t.id]?.days[wDate]?.shift));
    if (offTechs.length > 7) {
      let excess = offTechs.length - 7;
      for (const tech of offTechs) {
        if (excess <= 0) break;
        const techSched = result[tech.id];
        if (!techSched || !techSched.days[wDate]) continue;
        const day = techSched.days[wDate];
        if (day.shift === 'FG' && !day.isOffRequestFulfilled && !day.manualOverride) {
          techSched.days[wDate] = {
            date: wDate,
            shift: 'TB',
            notes: 'Dia Trabalhado (Diluição de Folgas Meio de Semana 5x2)'
          };
          excess--;
        }
      }
    }
  }

  // 4. Reexecução obrigatória ao final da cobertura: mínimo 8 folgas/mês e trava anti-7 dias seguidos
  ensureMinMonthlyOffs(result, sortedDates, activeTechs);
  enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);
}


