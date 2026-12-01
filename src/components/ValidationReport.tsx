import React from 'react';
import { AuditResult } from '../utils/validator';
import { Technician } from '../types';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Sparkles,
  Info
} from 'lucide-react';

interface ValidationReportProps {
  auditResult: AuditResult;
  technicians: Technician[];
  onAutoFix?: () => void;
  onOpenGenerator: () => void;
}

export const ValidationReport: React.FC<ValidationReportProps> = ({
  auditResult,
  onOpenGenerator
}) => {
  const { score, isValid, issues } = auditResult;

  // Breakdown checks: strictly 7 consecutive days and off request conflicts
  const consecutiveErrors = issues.filter(i => i.type === 'consecutive_days');
  const unfulfilledRequests = issues.filter(i => i.type === 'unfulfilled_request');

  return (
    <div className="space-y-6">
      {/* Top Banner Card */}
      <div className={`p-6 rounded-xl border shadow-xs flex flex-wrap items-center justify-between gap-4 transition-colors ${
        isValid || issues.length === 0
          ? 'bg-[#DCFCE7]/50 border-[#86EFAC] dark:bg-emerald-950/30 dark:border-emerald-800/60'
          : 'bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-900/50'
      }`}>
        <div className="flex items-center gap-4">
          <div className={`w-14 h-14 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
            isValid || issues.length === 0
              ? 'bg-emerald-700 text-white'
              : 'bg-[#E1261C] text-white'
          }`}>
            {isValid || issues.length === 0 ? <ShieldCheck className="w-8 h-8" /> : <AlertTriangle className="w-8 h-8" />}
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-extrabold text-[#1F2937] dark:text-white">
                Auditoria de Conformidade e Conflitos
              </h2>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold tabular-nums ${
                isValid || issues.length === 0
                  ? 'bg-[#DCFCE7] dark:bg-emerald-900/60 text-[#166534] dark:text-emerald-200'
                  : 'bg-red-100 dark:bg-red-900/60 text-[#B81D15] dark:text-red-200'
              }`}>
                Score: {score}%
              </span>
            </div>
            <p className="text-xs text-[#6B7280] dark:text-neutral-300 mt-1 max-w-xl">
              {isValid || issues.length === 0
                ? 'Tudo em conformidade! Nenhum colaborador com 7 dias seguidos de trabalho e nenhuma solicitação de folga em conflito na escala.'
                : `A escala possui ${consecutiveErrors.length} caso(s) de 7+ dias seguidos e ${unfulfilledRequests.length} conflito(s) de folga que necessitam de ajuste.`}
            </p>
          </div>
        </div>

        <button
          onClick={onOpenGenerator}
          className="px-5 py-2.5 bg-[#E1261C] hover:bg-[#B81D15] text-white font-semibold rounded-xl text-xs flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-white" />
          <span>Redistribuir Escala Automaticamente</span>
        </button>
      </div>

      {/* Rules Checklist Grid: Exclusively 7 Consecutive Days and Off Request Conflicts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Rule 1: Max 6 consecutive days (no 7+ days) */}
        <div className="bg-white dark:bg-[#1E1E1E] rounded-xl p-5 border border-[#E5E7EB] dark:border-[#2E2E2E] shadow-xs transition-colors">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-[#6B7280] dark:text-neutral-400 uppercase tracking-wider">
              Limite de 7 Dias Seguidos (CLT 6x1)
            </span>
            {consecutiveErrors.length === 0 ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
              <XCircle className="w-5 h-5 text-[#E1261C]" />
            )}
          </div>
          <div className="text-base font-bold text-[#1F2937] dark:text-white tabular-nums">
            {consecutiveErrors.length === 0 ? 'Conforme (Máx 6 dias)' : `${consecutiveErrors.length} violação(ões)`}
          </div>
          <p className="text-xs text-[#6B7280] dark:text-neutral-400 mt-1">
            Proibido trabalhar 7 ou mais dias seguidos sem dia de descanso.
          </p>
        </div>

        {/* Rule 2: Off Requests fulfillment */}
        <div className="bg-white dark:bg-[#1E1E1E] rounded-xl p-5 border border-[#E5E7EB] dark:border-[#2E2E2E] shadow-xs transition-colors">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-[#6B7280] dark:text-neutral-400 uppercase tracking-wider">
              Conflitos de Solicitações de Folga
            </span>
            {unfulfilledRequests.length === 0 ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            )}
          </div>
          <div className="text-base font-bold text-[#1F2937] dark:text-white tabular-nums">
            {unfulfilledRequests.length === 0 ? 'Sem Conflitos (Tudo Atendido)' : `${unfulfilledRequests.length} solicitação(ões) não atendida(s)`}
          </div>
          <p className="text-xs text-[#6B7280] dark:text-neutral-400 mt-1">
            Garante que datas solicitadas pelos colaboradores não coincidam com trabalho ativo.
          </p>
        </div>
      </div>

      {/* Issues List */}
      <div className="bg-white dark:bg-[#1E1E1E] rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E] shadow-xs overflow-hidden transition-colors">
        <div className="p-4 border-b border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between bg-[#F4F5F7]/70 dark:bg-[#262626]">
          <h3 className="font-bold text-[#1F2937] dark:text-white text-sm flex items-center gap-2 tabular-nums">
            <Info className="w-4 h-4 text-[#E1261C]" />
            Falhas e Conflitos Ativos ({issues.length})
          </h3>
          <span className="text-xs text-[#6B7280] dark:text-neutral-400 tabular-nums">
            {consecutiveErrors.length} falhas de 7 dias | {unfulfilledRequests.length} conflitos de folga
          </span>
        </div>

        {issues.length === 0 ? (
          <div className="p-10 text-center text-[#6B7280] dark:text-neutral-400 flex flex-col items-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mb-2" />
            <span className="font-bold text-[#1F2937] dark:text-neutral-100 text-sm">Tudo Certo! Nenhum Conflito Encontrado</span>
            <p className="text-xs text-[#6B7280] dark:text-neutral-400 max-w-md mt-1">
              Todas as regras foram rigorosamente verificadas: nenhum colaborador atinge 7 dias consecutivos de trabalho e todas as solicitações de folga cadastradas estão devidamente contempladas ou resolvidas.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#2E2E2E] max-h-96 overflow-y-auto">
            {issues.map(iss => {
              const isConsecutive = iss.type === 'consecutive_days';
              return (
                <div key={iss.id} className="p-4 hover:bg-[#F4F5F7] dark:hover:bg-[#262626] transition-colors flex items-start gap-3">
                  <div className={`mt-0.5 p-1 rounded-lg ${isConsecutive ? 'bg-red-100 dark:bg-red-950/60 text-[#B81D15] dark:text-red-400' : 'bg-[#FEF3C7] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-400'}`}>
                    {isConsecutive ? <XCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  </div>

                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[#1F2937] dark:text-neutral-100 text-xs">{iss.message}</span>
                      {iss.ddd && (
                        <span className="text-[10px] bg-[#F4F5F7] dark:bg-[#262626] text-[#1F2937] dark:text-neutral-300 px-1.5 py-0.5 rounded-md font-semibold">
                          DDD {iss.ddd}
                        </span>
                      )}
                      {iss.date && (
                        <span className="text-[10px] bg-red-50 dark:bg-[#E1261C]/20 text-[#B81D15] dark:text-red-300 px-1.5 py-0.5 rounded-md font-semibold">
                          {iss.date}
                        </span>
                      )}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                        isConsecutive
                          ? 'bg-red-100 dark:bg-red-950/60 text-[#B81D15] dark:text-red-400'
                          : 'bg-[#FEF3C7] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-400'
                      }`}>
                        {isConsecutive ? 'Falha 7 Dias Seguidos' : 'Conflito de Folga'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

