import React from 'react';
import { SchedulePeriod, AppUser } from '../types';
import { MONTHS_PT } from '../utils/dateUtils';
import { AuditResult } from '../utils/validator';
import {
  COORD_ALL_SUPERVISORS_SCOPE,
  isCoordinatorUser,
  isSupervisorUser
} from '../data/defaultLeaders';
import {
  Calendar,
  Sparkles,
  FileSpreadsheet,
  MessageSquare,
  Users,
  ShieldCheck,
  AlertTriangle,
  Layers,
  UserCheck,
  MapPin,
  ClipboardList,
  LogOut,
  User as UserIcon,
  Shield,
  Moon,
  Sun,
  Bell,
  BarChart3,
  FileText,
  Clock,
  Upload,
  Eye,
  SlidersHorizontal
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type AppTab =
  | 'matrix'
  | 'by_ddd'
  | 'individual'
  | 'audit'
  | 'whatsapp_push'
  | 'analytics'
  | 'banco_horas'
  | 'leaders';

interface HeaderProps {
  period: SchedulePeriod;
  auditResult: AuditResult;
  offRequestsCount: number;
  pendingRequestsCount?: number;
  activeTab: AppTab;
  currentUser: AppUser | null;
  activeDdds?: number[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenGenerator: () => void;
  onOpenRequests: () => void;
  onOpenTeam: () => void;
  onOpenTeamCsvReimport?: () => void;
  onOpenWhatsApp: () => void;
  onOpenAtestado?: () => void;
  onOpenBancoHorasModal?: () => void;
  onExportExcel: () => void;
  onLogout: () => void;
  // Coordinator -> Supervisor switcher
  isCoordinator?: boolean;
  linkedSupervisors?: AppUser[];
  selectedSupervisorId?: string;
  onSelectSupervisor?: (supervisorId: string) => void;
  // Admin Master Selector
  adminViewScope?: string;
  onChangeAdminViewScope?: (scope: string) => void;
  allLeaders?: AppUser[];
}

export const Header: React.FC<HeaderProps> = ({
  period,
  auditResult,
  offRequestsCount,
  pendingRequestsCount = 0,
  activeTab,
  currentUser,
  activeDdds = [],
  darkMode,
  onToggleDarkMode,
  onSelectTab,
  onOpenGenerator,
  onOpenRequests,
  onOpenTeam,
  onOpenTeamCsvReimport,
  onOpenWhatsApp,
  onOpenAtestado,
  onOpenBancoHorasModal,
  onExportExcel,
  onLogout,
  isCoordinator = false,
  linkedSupervisors = [],
  selectedSupervisorId = '',
  onSelectSupervisor,
  adminViewScope = 'all',
  onChangeAdminViewScope,
  allLeaders = []
}) => {
  const nextMonth = (period.startMonth + 1) % 12;
  const startYear = period.startYear;
  const nextYear = period.startMonth === 11 ? startYear + 1 : startYear;

  const periodLabel =
    period.durationMonths === 1
      ? `${MONTHS_PT[period.startMonth]} de ${startYear}`
      : `${MONTHS_PT[period.startMonth]} e ${MONTHS_PT[nextMonth]} de ${startYear === nextYear ? startYear : `${startYear}/${nextYear}`}`;

  const isAdmin = currentUser?.role === 'admin';
  const isLeader = currentUser?.role === 'leader';
  const isTechnician = currentUser?.role === 'technician';
  const hasManagerAccess = isAdmin || isLeader;
  const hasIssues = auditResult.issues.length > 0;

  const dddsText = activeDdds.length > 0 ? `DDDs ${activeDdds.join(', ')}` : 'Equipe Isolada';

  const coordsList = allLeaders
    .filter(l => isCoordinatorUser(l))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const supsList = allLeaders
    .filter(l => isSupervisorUser(l))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const otherLeadersList = allLeaders
    .filter(l => l.role === 'leader' && !isCoordinatorUser(l) && !isSupervisorUser(l))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-200 border-b ${
        darkMode
          ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white shadow-md'
          : 'bg-white border-[#E5E7EB] text-[#1F2937] shadow-xs'
      }`}
    >
      {/* Claro Red Top Accent Line */}
      <div className="h-1 w-full bg-gradient-to-r from-[#E1261C] via-[#B81D15] to-[#E1261C]" />

      {/* Top Navbar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        {/* App Title & Period */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#E1261C] flex items-center justify-center text-white shadow-sm shadow-[#E1261C]/25 shrink-0">
            <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1
                className={`text-sm sm:text-lg font-extrabold tracking-tight truncate ${
                  darkMode ? 'text-white' : 'text-[#1F2937]'
                }`}
              >
                Escala Técnica Regional SPI
              </h1>
              {isAdmin && (
                <span className="hidden md:inline text-[11px] font-bold text-[#E1261C] dark:text-red-400">
                  · Administração Mestre
                </span>
              )}
            </div>
            <div
              className={`flex items-center gap-1.5 text-[10px] sm:text-xs mt-0.5 flex-wrap ${
                darkMode ? 'text-neutral-400' : 'text-[#6B7280]'
              }`}
            >
              <span className="font-medium hidden xs:inline">Período:</span>
              <strong className={darkMode ? 'text-neutral-200' : 'text-[#1F2937]'}>{periodLabel}</strong>
              {activeDdds.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-[#B81D15] dark:text-red-400">{dddsText}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-bold text-[#1F2937] dark:text-neutral-200 tabular-nums">
                Regime {period.regime === '5x2' ? '5x2' : '6x1'}
              </span>
            </div>
          </div>
        </div>

        {/* User identification & Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {/* User Profile */}
          <div
            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center gap-1.5 ${
              darkMode
                ? 'bg-[#262626] text-neutral-100 border-[#3A3A3A]'
                : 'bg-[#F4F5F7] text-[#1F2937] border-[#E5E7EB]'
            }`}
          >
            {isAdmin ? (
              <Shield className="w-3.5 h-3.5 text-[#E1261C]" />
            ) : isLeader ? (
              <ShieldCheck className="w-3.5 h-3.5 text-[#E1261C]" />
            ) : (
              <UserIcon className="w-3.5 h-3.5 text-[#6B7280]" />
            )}
            <span className="truncate max-w-[140px] sm:max-w-[190px]">
              {currentUser?.name}
            </span>
            <span className="text-[10px] font-extrabold text-[#E1261C] dark:text-red-400 whitespace-nowrap">
              {isAdmin
                ? 'ADMIN'
                : isLeader
                ? isCoordinator
                  ? 'COORD'
                  : 'SUP'
                : currentUser?.ddd
                ? `DDD ${currentUser.ddd}`
                : 'TÉCNICO'}
            </span>
          </div>

          {/* Manager (Leader & Admin) Operational Controls */}
          {hasManagerAccess && (
            <>
              {/* Audit Score */}
              <button
                onClick={() => onSelectTab('audit')}
                className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center gap-1 transition-all cursor-pointer tabular-nums whitespace-nowrap ${
                  auditResult.score >= 90
                    ? darkMode
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800 hover:bg-emerald-900/80'
                      : 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC] hover:brightness-95'
                    : darkMode
                    ? 'bg-red-950/60 text-red-300 border-red-900 hover:bg-red-900/80'
                    : 'bg-red-50 text-[#B81D15] border-red-200 hover:bg-red-100'
                }`}
                title="Auditoria de conformidade legal"
              >
                {auditResult.score >= 90 ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#E1261C]" />
                )}
                <span>{auditResult.score}%</span>
              </button>

              {/* Off Requests Trigger */}
              <button
                onClick={onOpenRequests}
                className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer relative whitespace-nowrap ${
                  pendingRequestsCount > 0
                    ? darkMode
                      ? 'bg-amber-950/60 text-amber-300 border-amber-700'
                      : 'bg-amber-50 text-amber-900 border-amber-300'
                    : darkMode
                    ? 'bg-[#262626] hover:bg-[#303030] text-neutral-200 border-[#3A3A3A]'
                    : 'bg-white hover:bg-[#F4F5F7] text-[#1F2937] border-[#E5E7EB]'
                }`}
                title={pendingRequestsCount > 0 ? `${pendingRequestsCount} solicitações pendentes de análise` : 'Ver pedidos de folga'}
              >
                <ClipboardList className={`w-3.5 h-3.5 ${pendingRequestsCount > 0 ? 'text-amber-500' : 'text-[#E1261C]'}`} />
                <span>Pedidos</span>
                {pendingRequestsCount > 0 ? (
                  <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center tabular-nums">
                    {pendingRequestsCount}
                  </span>
                ) : offRequestsCount > 0 ? (
                  <span className="w-4 h-4 rounded-full bg-[#333333] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {offRequestsCount}
                  </span>
                ) : null}
              </button>

              {/* Team Management */}
              <button
                onClick={onOpenTeam}
                className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-[#262626] hover:bg-[#303030] text-neutral-200 border-[#3A3A3A]'
                    : 'bg-white hover:bg-[#F4F5F7] text-[#1F2937] border-[#E5E7EB]'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#6B7280] dark:text-neutral-400" />
                <span>Equipe</span>
              </button>

              {/* Discrete CSV Team Reimport */}
              {onOpenTeamCsvReimport && (
                <button
                  onClick={onOpenTeamCsvReimport}
                  className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    darkMode
                      ? 'bg-[#262626] hover:bg-[#303030] text-neutral-200 border-[#3A3A3A]'
                      : 'bg-white hover:bg-[#F4F5F7] text-[#1F2937] border-[#E5E7EB]'
                  }`}
                  title="Atualizar ou reimportar lista via arquivo .CSV"
                >
                  <Upload className="w-3.5 h-3.5 text-[#E1261C]" />
                  <span className="hidden md:inline">Atualizar CSV</span>
                </button>
              )}

              {/* WhatsApp Broadcast */}
              <button
                onClick={onOpenWhatsApp}
                className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-emerald-950/50 hover:bg-emerald-900/70 text-emerald-300 border-emerald-800'
                    : 'bg-[#DCFCE7] hover:brightness-95 text-[#166534] border-[#86EFAC]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>WhatsApp</span>
              </button>

              {/* Banco de Horas Upload Modal Trigger */}
              {onOpenBancoHorasModal && (
                <button
                  onClick={onOpenBancoHorasModal}
                  className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    darkMode
                      ? 'bg-[#262626] hover:bg-[#303030] text-neutral-200 border-[#3A3A3A]'
                      : 'bg-white hover:bg-[#F4F5F7] text-[#1F2937] border-[#E5E7EB]'
                  }`}
                  title="Fazer Upload de Arquivo .CSV do Banco de Horas"
                >
                  <Clock className="w-3.5 h-3.5 text-[#E1261C]" />
                  <span>Banco de Horas</span>
                </button>
              )}

              {/* Excel Export */}
              <button
                onClick={onExportExcel}
                className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-[#262626] hover:bg-[#303030] text-neutral-200 border-[#3A3A3A]'
                    : 'bg-white hover:bg-[#F4F5F7] text-[#1F2937] border-[#E5E7EB]'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Excel</span>
              </button>

              {/* Auto Generator (Primary Claro Red CTA) */}
              <button
                onClick={onOpenGenerator}
                className="px-3 py-1 sm:px-3.5 sm:py-1.5 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-xl text-[11px] sm:text-xs flex items-center gap-1 shadow-sm shadow-[#E1261C]/20 transition-all cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-white" />
                <span>Gerar Escala</span>
              </button>
            </>
          )}

          {/* Technician Controls (Strictly for Technicians) */}
          {isTechnician && (
            <>
              <button
                onClick={onOpenRequests}
                className="px-2.5 py-1.5 sm:px-3 sm:py-1.5 bg-[#E1261C] hover:bg-[#B81D15] text-white rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap"
              >
                <ClipboardList className="w-3.5 h-3.5 text-white" />
                <span>Solicitar Folga</span>
              </button>

              {onOpenAtestado && (
                <button
                  onClick={onOpenAtestado}
                  className={`px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    darkMode
                      ? 'bg-[#262626] hover:bg-[#303030] text-red-300 border-red-900/60'
                      : 'bg-red-50 hover:bg-red-100 text-[#B81D15] border-red-200'
                  }`}
                  title="Anexar Atestado Médico para análise do Líder"
                >
                  <FileText className="w-3.5 h-3.5 text-[#E1261C]" />
                  <span>Anexo Atestado</span>
                </button>
              )}

              <button
                onClick={onOpenWhatsApp}
                className={`px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border-emerald-800'
                    : 'bg-[#DCFCE7] hover:brightness-95 text-[#166534] border-[#86EFAC]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Meu </span>
                <span>WhatsApp</span>
              </button>
            </>
          )}

          {/* PWA INSTALL BUTTON */}
          <PWAInstallButton />

          {/* DARK MODE TOGGLE BUTTON */}
          <button
            onClick={onToggleDarkMode}
            className={`p-1.5 sm:px-3 sm:py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
              darkMode
                ? 'bg-[#262626] text-amber-400 border-[#3A3A3A] hover:bg-[#303030]'
                : 'bg-white text-[#1F2937] border-[#E5E7EB] hover:bg-[#F4F5F7]'
            }`}
            title={darkMode ? 'Alternar para Modo Claro' : 'Alternar para Modo Noturno'}
          >
            {darkMode ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Modo Claro</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#E1261C]" />
                <span className="hidden sm:inline">Modo Noturno</span>
              </>
            )}
          </button>

          {/* Logout / Switch User */}
          <button
            onClick={onLogout}
            className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
              darkMode
                ? 'text-neutral-400 hover:text-red-400 hover:bg-red-950/40 border-[#3A3A3A]'
                : 'text-[#6B7280] hover:text-[#E1261C] hover:bg-red-50 border-[#E5E7EB]'
            }`}
            title="Sair / Trocar de Usuário"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hierarchy / Master Selector Bar (for Coordinators & Admin) */}
      {(isCoordinator || isAdmin) && (
        <div
          className={`border-t ${
            darkMode ? 'bg-[#171717] border-[#2E2E2E]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5">
            {isCoordinator && onSelectSupervisor && (
              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                <label
                  htmlFor="coord-supervisor-selector"
                  className="text-[11px] font-extrabold uppercase tracking-wider text-[#B81D15] dark:text-red-400 flex items-center gap-1.5 shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>SELETOR DE GESTÃO (COORDENADOR):</span>
                </label>
                <select
                  id="coord-supervisor-selector"
                  value={selectedSupervisorId}
                  onChange={e => onSelectSupervisor(e.target.value)}
                  className={`text-xs font-bold rounded-xl px-3 py-1.5 border focus:ring-2 focus:ring-[#E1261C] cursor-pointer min-w-[280px] sm:min-w-[380px] ${
                    darkMode
                      ? 'bg-[#262626] border-[#3A3A3A] text-white'
                      : 'bg-white border-[#E5E7EB] text-[#1F2937]'
                  }`}
                >
                  {linkedSupervisors.length > 0 && (
                    <option value={COORD_ALL_SUPERVISORS_SCOPE}>
                      Todos os Meus Supervisores (Visão Consolidada da Coordenação) — {linkedSupervisors.length} equipe(s)
                    </option>
                  )}
                  {linkedSupervisors.map(sup => (
                    <option key={sup.id} value={sup.id}>
                      [SUP] {sup.name} ({sup.funcao || 'SUP'})
                    </option>
                  ))}
                  <option value="">Minha Lista Direta (Supervisores)</option>
                </select>
              </div>
            )}

            {isAdmin && onChangeAdminViewScope && (
              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                <label
                  htmlFor="admin-master-selector"
                  className="text-[11px] font-extrabold uppercase tracking-wider text-[#B81D15] dark:text-red-400 flex items-center gap-1.5 shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Seletor Mestre (ADM):</span>
                </label>
                <select
                  id="admin-master-selector"
                  value={adminViewScope}
                  onChange={e => onChangeAdminViewScope(e.target.value)}
                  className={`text-xs font-bold rounded-xl px-3 py-1.5 border focus:ring-2 focus:ring-[#E1261C] cursor-pointer min-w-[280px] sm:min-w-[360px] ${
                    darkMode
                      ? 'bg-[#262626] border-[#3A3A3A] text-white'
                      : 'bg-white border-[#E5E7EB] text-[#1F2937]'
                  }`}
                >
                  <option value="all">Todos os Colaboradores (Visão Consolidada Geral)</option>
                  {coordsList.length > 0 && (
                    <optgroup label="Coordenadores (Lista Direta / Equipes Vinculadas)">
                      {coordsList.map(coord => (
                        <React.Fragment key={coord.id}>
                          <option value={`leader:${coord.id}`}>
                            [COORD] {coord.name} — Lista Direta ({coord.funcao})
                          </option>
                          <option value={`coord_subtree:${coord.id}`}>
                            [COORD + SUPS] {coord.name} — Equipes dos Supervisores
                          </option>
                        </React.Fragment>
                      ))}
                    </optgroup>
                  )}
                  {supsList.length > 0 && (
                    <optgroup label="Supervisores (Equipes Operacionais)">
                      {supsList.map(sup => (
                        <option key={sup.id} value={`leader:${sup.id}`}>
                          [SUP] {sup.name} ({sup.funcao || 'SUP'})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherLeadersList.length > 0 && (
                    <optgroup label="Outros Líderes">
                      {otherLeadersList.map(l => (
                        <option key={l.id} value={`leader:${l.id}`}>
                          {l.name} ({l.funcao || 'LÍDER'})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            )}

            {isCoordinator && linkedSupervisors.length === 0 && (
              <span className="text-[11px] text-[#6B7280] dark:text-neutral-400">
                Adicione seus Supervisores cadastrados na aba <strong>Equipe</strong> ou via <strong>CSV</strong> para visualizar a escala deles e de suas equipes.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Navigation Tabs - Dark Graphite Executive Nav Bar */}
      {hasManagerAccess && (
        <div className="bg-[#1F2937] dark:bg-[#141414] border-t border-[#333333] dark:border-[#2E2E2E]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 flex-nowrap min-w-max sm:min-w-0">
              <button
                onClick={() => onSelectTab('matrix')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'matrix'
                    ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                    : 'text-neutral-200 hover:bg-white/10 hover:text-white'
                }`}
                title="Visão Geral - Matriz Completa da Escala"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Matriz Completa</span>
              </button>

              <button
                onClick={() => onSelectTab('by_ddd')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'by_ddd'
                    ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                    : 'text-neutral-200 hover:bg-white/10 hover:text-white'
                }`}
                title="Escala dividida por Região DDD"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Região DDD</span>
              </button>

              <button
                onClick={() => onSelectTab('individual')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'individual'
                    ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                    : 'text-neutral-200 hover:bg-white/10 hover:text-white'
                }`}
                title="Visão e calendário individual do técnico"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Individual Técnico</span>
              </button>

              <button
                onClick={() => onSelectTab('banco_horas')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'banco_horas'
                    ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                    : 'text-neutral-200 hover:bg-white/10 hover:text-white'
                }`}
                title="Controle e Extrato do Banco de Horas"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Banco de Horas</span>
              </button>

              <button
                onClick={() => onSelectTab('audit')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'audit'
                    ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                    : 'text-neutral-200 hover:bg-white/10 hover:text-white'
                }`}
                title="Auditoria de conformidade: falhas de 7 dias e conflitos de folga"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Auditoria</span>
                {hasIssues && (
                  <span className="px-1.5 py-0.2 rounded bg-white text-[#E1261C] text-[10px] font-black tabular-nums">
                    {auditResult.issues.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => onSelectTab('whatsapp_push')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'whatsapp_push'
                    ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                    : 'text-neutral-200 hover:bg-white/10 hover:text-white'
                }`}
                title="Notificações WhatsApp enviadas 24h antes da folga"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>WhatsApp (24h)</span>
              </button>

              <button
                onClick={() => onSelectTab('analytics')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'analytics'
                    ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                    : 'text-neutral-200 hover:bg-white/10 hover:text-white'
                }`}
                title="Painel e Dashboard com gráficos e análises"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Dashboard & Análises</span>
              </button>

              {isAdmin && (
                <button
                  onClick={() => onSelectTab('leaders')}
                  className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'leaders'
                      ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                  title="Cadastrar e gerenciar Coordenadores, Supervisores, CSVs e PINs"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Gestão de Líderes (ADM)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs - STRICTLY for Collaborators (Technicians) */}
      {isTechnician && (
        <div className="bg-[#1F2937] dark:bg-[#141414] border-t border-[#333333] dark:border-[#2E2E2E]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
            <button
              onClick={() => onSelectTab('individual')}
              className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'individual'
                  ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                  : 'text-neutral-200 hover:bg-white/10 hover:text-white'
              }`}
              title="Sua escala e calendário individual"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Minha Escala</span>
            </button>

            <button
              onClick={() => onSelectTab('banco_horas')}
              className={`py-1.5 px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'banco_horas'
                  ? 'bg-[#E1261C] text-white shadow-xs font-extrabold'
                  : 'text-neutral-200 hover:bg-white/10 hover:text-white'
              }`}
              title="Seu extrato e saldo individual do Banco de Horas"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Banco de Horas</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
