import {
  Technician,
  TechnicianSchedule,
  ValidationIssue,
  TechnicianStats,
  OffRequest
} from '../types';
import { DDD_INFO } from '../data/defaultTechnicians';
import { isSaturday, isSunday, extractWeekends, parseDateKey, formatDateKey, formatDisplayDate } from './dateUtils';

export interface AuditResult {
  isValid: boolean;
  score: number; // 0 to 100
  issues: ValidationIssue[];
  techStats: Record<string, TechnicianStats>;
  globalStats: {
    totalShifts: number;
    totalOffs: number;
    totalDoubleWeekends: number;
    totalViolations: number;
    criticalViolationsCount: number;
    requestsSatisfactionRate: number;
  };
}

export function isWorkingShift(shift?: string): boolean {
  return shift === 'TB' || shift === 'T';
}

export function isOffShift(shift?: string): boolean {
  if (!shift) return false;
  // Rule: All nomenclatures in the legend break the 7 consecutive work days,
  // with the sole exception of TB (Dia Trabalhado).
  return !isWorkingShift(shift);
}

export function validateSchedule(
  technicians: Technician[],
  schedules: Record<string, TechnicianSchedule>,
  dates: string[],
  offRequests: OffRequest[] = []
): AuditResult {
  const issues: ValidationIssue[] = [];
  const techStats: Record<string, TechnicianStats> = {};
  const activeTechs = technicians.filter(t => t.active);
  const weekends = extractWeekends(dates);

  let totalDoubleWeekendsAll = 0;
  let totalWorkDaysAll = 0;
  let totalOffsAll = 0;

  // 1. Validate each technician's individual schedule
  for (const tech of activeTechs) {
    const techSched = schedules[tech.id];
    let workDaysCount = 0;
    let offDaysCount = 0;
    let weekendOffsCount = 0;
    let doubleWeekendsCount = 0;
    let maxConsecutive = 0;
    let currentConsecutive = 0;
    let inversionsCount = 0;

    if (techSched && techSched.days) {
      for (let i = 0; i < dates.length; i++) {
        const dateKey = dates[i];
        const day = techSched.days[dateKey];
        const shift = day ? day.shift : 'TB';

        const isOff = isOffShift(shift);

        if (isOff) {
          offDaysCount++;
          if (isSaturday(dateKey) || isSunday(dateKey)) {
            weekendOffsCount++;
          }

          if (currentConsecutive > maxConsecutive) {
            maxConsecutive = currentConsecutive;
          }
          currentConsecutive = 0;
        } else {
          // Working day (TB or FN)
          if (shift === 'TB' || shift === 'T') {
            workDaysCount++;
          }
          currentConsecutive++;
          if (currentConsecutive > maxConsecutive) {
            maxConsecutive = currentConsecutive;
          }

          // Check if reached 7 or more consecutive work days (CLT 6x1 violation)
          if (currentConsecutive > 6) {
            issues.push({
              id: `consecutive-${tech.id}-${dateKey}`,
              type: 'consecutive_days',
              severity: 'error',
              technicianId: tech.id,
              technicianName: tech.name,
              date: dateKey,
              ddd: tech.ddd,
              message: `${tech.name} atingiu ${currentConsecutive} dias seguidos de trabalho em ${dateKey} (limite máximo: 6 dias).`
            });
          }
        }
      }

      // Contagem de Folgas Dupladas:
      // 1) 2 dias seguidos com FD em qualquer dia da semana (ex: qui+sex, sex+sáb, sáb+dom, dom+seg)
      // 2) Finais de semana (Sáb + Dom) com folga mútua, com a regra estrita: Férias (FR / FE) NÃO contam como folga duplada!
      const countedDoubleDays = new Set<string>();

      // Passo 1: Reconhecer quaisquer 2 dias seguidos com 'FD' (Folga Duplada)
      for (let i = 0; i < dates.length - 1; i++) {
        const d1 = dates[i];
        const d2 = dates[i + 1];
        const shift1 = techSched.days[d1]?.shift;
        const shift2 = techSched.days[d2]?.shift;

        if (shift1 === 'FD' && shift2 === 'FD') {
          doubleWeekendsCount++;
          countedDoubleDays.add(d1);
          countedDoubleDays.add(d2);
          i++; // Avança para não contar o mesmo par duas vezes
        }
      }

      // Passo 2: Finais de semana (Sábado + Domingo) de folga (exceto FÉRIAS FR/FE e pares já computados)
      for (const wk of weekends) {
        const satShift = techSched.days[wk.saturday]?.shift;
        const sunShift = techSched.days[wk.sunday]?.shift;

        if ((satShift === 'FG' || satShift === 'FC' || satShift === 'F') && (sunShift === 'TB' || sunShift === 'T')) {
          inversionsCount++;
        }

        // FÉRIAS (FR ou FE) NUNCA devem ser computadas como folga duplada!
        const isSatVacation = satShift === 'FR' || satShift === 'FE';
        const isSunVacation = sunShift === 'FR' || sunShift === 'FE';
        if (isSatVacation || isSunVacation) {
          continue;
        }

        // Se o sábado ou domingo já foram contabilizados como par de FD, não duplicar
        if (countedDoubleDays.has(wk.saturday) || countedDoubleDays.has(wk.sunday)) {
          continue;
        }

        const isSatOff = isOffShift(satShift);
        const isSunOff = isOffShift(sunShift);

        if (isSatOff && isSunOff) {
          doubleWeekendsCount++;
          countedDoubleDays.add(wk.saturday);
          countedDoubleDays.add(wk.sunday);
        }
      }
    }

    totalDoubleWeekendsAll += doubleWeekendsCount;
    totalWorkDaysAll += workDaysCount;
    totalOffsAll += offDaysCount;

    // Check off requests for this tech: report strictly unresolved conflicts
    const techRequests = offRequests.filter(r => r.technicianId === tech.id);
    let fulfilled = 0;
    for (const req of techRequests) {
      const shift = techSched?.days[req.date]?.shift;
      if (isOffShift(shift)) {
        fulfilled++;
      } else {
        // Active unresolved conflict: technician has requested off but is scheduled to work TB
        issues.push({
          id: `unfulfilled-req-${req.id}`,
          type: 'unfulfilled_request',
          severity: 'error',
          technicianId: tech.id,
          technicianName: tech.name,
          date: req.date,
          ddd: tech.ddd,
          message: `Conflito de folga: ${tech.name} em ${req.date} (${req.reasonCategory}${req.notes.length > 0 ? `: ${req.notes.join(', ')}` : ''}) está escalado para trabalhar.`
        });
      }
    }

    techStats[tech.id] = {
      technicianId: tech.id,
      totalWorkDays: workDaysCount,
      totalOffDays: offDaysCount,
      doubleWeekendsCount,
      weekendDaysOff: weekendOffsCount,
      maxConsecutiveWorkDays: maxConsecutive,
      inversionsCount,
      requestsFulfilled: fulfilled,
      requestsTotal: techRequests.length
    };
  }

  // Calculate score strictly based on active violations (7 days failure and off conflicts)
  const errorCount = issues.length;
  let score = 100 - (errorCount * 25);
  if (score < 0) score = 0;

  const totalReqs = offRequests.length;
  const totalFulfilled = offRequests.filter(r => {
    const shift = schedules[r.technicianId]?.days[r.date]?.shift;
    return isOffShift(shift);
  }).length;

  return {
    isValid: errorCount === 0,
    score,
    issues,
    techStats,
    globalStats: {
      totalShifts: totalWorkDaysAll,
      totalOffs: totalOffsAll,
      totalDoubleWeekends: totalDoubleWeekendsAll,
      totalViolations: issues.length,
      criticalViolationsCount: errorCount,
      requestsSatisfactionRate: totalReqs > 0 ? Math.round((totalFulfilled / totalReqs) * 100) : 100
    }
  };
}

export interface CltViolationDetails {
  hasViolation: boolean;
  consecutiveDays: number;
  startDate: string;
  endDate: string;
  targetDate: string;
  ruleCode: string;
  message: string;
}

/**
 * Validação Trabalhista CLT Pré-Envio de Folga:
 * Analisa 7 dias para trás e 7 dias para frente a partir da data solicitada.
 * Simula a aprovação pelo administrador (troca de finais de semana ou concessão em dias úteis).
 * Se resultar em 7 ou mais dias trabalhados seguidos (consecutive TB >= 7),
 * bloqueia o envio e retorna os detalhes da infração trabalhista (Artigo 67 CLT e OJ 410 TST).
 */
export function checkCltConsecutiveWorkViolation(
  technicianId: string,
  requestedDate: string,
  schedules: Record<string, { days: Record<string, { shift: string }> }>,
  technicianName?: string
): CltViolationDetails {
  const noViolation: CltViolationDetails = {
    hasViolation: false,
    consecutiveDays: 0,
    startDate: '',
    endDate: '',
    targetDate: requestedDate,
    ruleCode: '',
    message: ''
  };

  if (!technicianId || !requestedDate) {
    return noViolation;
  }

  const isReqSat = isSaturday(requestedDate);
  const isReqSun = isSunday(requestedDate);

  // Solicitação de folga em dia útil (Seg-Sex) converte o dia pedido em folga (FB/FP)
  // e não cria nenhum novo dia trabalhado, portanto nunca causa infração de 7 dias seguidos.
  if (!isReqSat && !isReqSun) {
    return noViolation;
  }

  const reqDt = parseDateKey(requestedDate);

  // Janela estrita de análise: 7 dias para trás e 7 dias para frente
  const windowDates: string[] = [];
  for (let offset = -7; offset <= 7; offset++) {
    const dt = new Date(reqDt.getTime() + offset * 24 * 60 * 60 * 1000);
    windowDates.push(formatDateKey(dt));
  }

  const swappedWorkDate = isReqSat
    ? formatDateKey(new Date(reqDt.getTime() + 24 * 60 * 60 * 1000))
    : formatDateKey(new Date(reqDt.getTime() - 24 * 60 * 60 * 1000));

  // Mapa de turnos simulados caso a solicitação de fim de semana seja aprovada pelo gestor.
  // Dias sem registro na escala NÃO são fabricados como 'TB'.
  const techSched = schedules[technicianId];
  const simulatedShifts: Record<string, string> = {};

  for (const d of windowDates) {
    if (d === requestedDate) {
      simulatedShifts[d] = 'FG';
    } else if (d === swappedWorkDate) {
      simulatedShifts[d] = 'TB';
    } else {
      simulatedShifts[d] = techSched?.days?.[d]?.shift || '';
    }
  }

  // Avalia a sequência contínua de TB que passa pelo dia de fim de semana convertido em TB
  const swappedIdx = windowDates.indexOf(swappedWorkDate);
  if (swappedIdx === -1) {
    return noViolation;
  }

  let left = swappedIdx;
  while (left > 0 && isWorkingShift(simulatedShifts[windowDates[left - 1]])) {
    left--;
  }

  let right = swappedIdx;
  while (right < windowDates.length - 1 && isWorkingShift(simulatedShifts[windowDates[right + 1]])) {
    right++;
  }

  const streakLength = right - left + 1;
  const streakStart = windowDates[left];
  const streakEnd = windowDates[right];

  if (streakLength >= 7) {
    const techDisplayName = technicianName || 'Colaborador';
    const ruleCode = 'Artigo 67 da CLT e OJ 410 da SDI-1 do TST';
    const message = `Atenção: Caso esta solicitação de folga para ${formatDisplayDate(requestedDate)} seja aceita pelo administrador, ${techDisplayName} terá ${streakLength} dias trabalhados seguidos (de ${formatDisplayDate(streakStart)} a ${formatDisplayDate(streakEnd)}), infringindo regras trabalhistas da CLT.\n\nSolicitação não será enviada por violar regra de 7 dias seguidos.`;

    return {
      hasViolation: true,
      consecutiveDays: streakLength,
      startDate: streakStart,
      endDate: streakEnd,
      targetDate: requestedDate,
      ruleCode,
      message
    };
  }

  return {
    ...noViolation,
    consecutiveDays: streakLength
  };
}
