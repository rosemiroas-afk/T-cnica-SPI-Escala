import React from 'react';
import { Technician, TechnicianSchedule, SchedulePeriod, OffRequest } from '../types';
import { extractWeekends, formatDisplayDate } from '../utils/dateUtils';
import { getDddInfo } from '../data/defaultTechnicians';
import { AuditResult } from '../utils/validator';
import { MapPin, Users, Star, Calendar, ShieldCheck } from 'lucide-react';

interface DDDViewProps {
  technicians: Technician[];
  schedules: Record<string, TechnicianSchedule>;
  dates: string[];
  period: SchedulePeriod;
  auditResult: AuditResult;
}

export const DDDView: React.FC<DDDViewProps> = ({
  technicians,
  schedules,
  dates,
  auditResult
}) => {
  const weekends = extractWeekends(dates);
  const activeTechs = technicians.filter(t => t.active !== false);

  const ddds = Array.from(new Set(activeTechs.map(t => t.ddd))).sort((a, b) => a - b);

  return (
    <div className="space-y-6">
      {/* Intro info */}
      <div className="bg-white dark:bg-[#1E1E1E] rounded-xl p-5 border border-[#E5E7EB] dark:border-[#2E2E2E] shadow-xs flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-base font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#E1261C]" />
            Distribuição Regional por Região DDD
          </h2>
          <p className="text-xs text-[#6B7280] dark:text-neutral-400 mt-0.5">
            Acompanhe o revezamento dos fins de semana duplados e a garantia de cobertura diária para cada base operacional.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#6B7280] dark:text-neutral-400">Total:</span>
          <span className="text-xs font-bold text-[#1F2937] dark:text-neutral-100 bg-[#F4F5F7] dark:bg-[#262626] px-2.5 py-1 rounded-lg border border-[#E5E7EB] dark:border-[#2E2E2E] tabular-nums">
            {activeTechs.length} colaboradores ativos
          </span>
        </div>
      </div>

      {ddds.length === 0 ? (
        <div className="bg-white dark:bg-[#1E1E1E] rounded-xl p-8 border border-[#E5E7EB] dark:border-[#2E2E2E] text-center text-sm text-[#6B7280] dark:text-neutral-400">
          Nenhum colaborador ativo na equipe atual. Importe ou cadastre colaboradores para visualizar a distribuição por DDD.
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {ddds.map(ddd => {
          const info = getDddInfo(ddd);
          const dddTechs = activeTechs.filter(t => t.ddd === ddd);

          return (
            <div
              key={ddd}
              className="bg-white dark:bg-[#1E1E1E] rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E] shadow-sm overflow-hidden flex flex-col"
            >
              {/* Card Header */}
              <div className="p-5 border-b border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between bg-[#F4F5F7]/70 dark:bg-[#1A1A1A]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#E1261C] text-white font-extrabold flex items-center justify-center text-sm shadow-xs tabular-nums">
                    {ddd}
                  </div>
                  <div>
                    <h3 className="font-bold text-[#1F2937] dark:text-white text-base flex items-center gap-2">
                      <span>DDD {ddd}</span>
                      <span className="text-xs font-normal text-[#6B7280] dark:text-neutral-400 tabular-nums">• {dddTechs.length} colaboradores</span>
                    </h3>
                    <p className="text-xs text-[#6B7280] dark:text-neutral-400">{info?.region}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-wider text-[#6B7280] dark:text-neutral-400 font-bold block">
                    Mínimo em Campo
                  </span>
                  <span className="text-xs font-bold text-[#166534] dark:text-emerald-300 bg-[#DCFCE7] dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-[#86EFAC] dark:border-emerald-800 tabular-nums">
                    {info?.minStaff || 2} colaboradores/dia
                  </span>
                </div>
              </div>

              {/* Technicians in this DDD */}
              <div className="p-4 border-b border-[#E5E7EB] dark:border-[#2E2E2E] bg-[#F4F5F7]/40 dark:bg-[#262626]/40">
                <span className="text-[11px] font-bold text-[#6B7280] dark:text-neutral-400 uppercase tracking-wider block mb-2">
                  Integrantes da Região:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {dddTechs.map(t => {
                    const stats = auditResult.techStats[t.id];
                    return (
                      <span
                        key={t.id}
                        className="text-xs bg-white dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-2.5 py-1 text-[#1F2937] dark:text-neutral-100 font-medium shadow-2xs flex items-center gap-1.5"
                      >
                        <span>{t.name}</span>
                        {stats && stats.doubleWeekendsCount > 0 && (
                          <span title="Possui fim de semana duplado">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Revezamento dos Finais de Semana Duplados */}
              <div className="p-4 flex-1">
                <h4 className="text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#E1261C]" />
                  Revezamento dos Fins de Semana Duplados (Sáb + Dom)
                </h4>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {weekends.map(wk => {
                    // Find who in this DDD has double off this weekend
                    const offTechs = dddTechs.filter(t => {
                      const sat = schedules[t.id]?.days[wk.saturday]?.shift;
                      const sun = schedules[t.id]?.days[wk.sunday]?.shift;
                      return (sat === 'FD' || sat === 'FG' || sat === 'F') && (sun === 'FD' || sun === 'FG' || sun === 'F');
                    });

                    // Count how many are working
                    const workingCount = dddTechs.length - offTechs.length;

                    return (
                      <div
                        key={wk.id}
                        className="p-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E] bg-[#F4F5F7]/60 dark:bg-[#262626] hover:bg-[#F4F5F7] dark:hover:bg-[#2E2E2E] transition-colors flex items-center justify-between text-xs"
                      >
                        <div className="flex-1">
                          <span className="font-bold text-[#1F2937] dark:text-white block text-xs tabular-nums">
                            {formatDisplayDate(wk.saturday)} &amp; {formatDisplayDate(wk.sunday)}
                          </span>

                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            {offTechs.length === 0 ? (
                              <span className="text-[11px] text-[#6B7280] dark:text-neutral-400 italic">
                                Todos em regime normal de trabalho / revezamento
                              </span>
                            ) : (
                              offTechs.map(t => (
                                <span
                                  key={t.id}
                                  className="text-[11px] px-2 py-0.5 rounded-md bg-[#FEF3C7] dark:bg-amber-950/70 text-[#92400E] dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-800 flex items-center gap-1"
                                >
                                  <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                                  {t.name} (Folga Dupla)
                                </span>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="text-right pl-3 shrink-0 tabular-nums">
                          <span className="text-[10px] text-[#6B7280] dark:text-neutral-400 block">Ativos no FDS:</span>
                          <span className={`font-bold text-xs ${workingCount < (info?.minStaff || 1) ? 'text-[#E1261C]' : 'text-[#166534] dark:text-emerald-400'}`}>
                            {workingCount} de {dddTechs.length}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
};
