import React, { useState, useMemo } from 'react';
import { AppUser } from '../types';
import { ParsedTeamRow, parseTeamCsv, generateTeamCsvTemplate, extractDddAndPhone } from '../utils/csvTeamParser';
import { isCoordinatorUser } from '../data/defaultLeaders';
import {
  KeyRound,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  LogOut,
  Users,
  X,
  ArrowRight,
  UserCheck,
  Search
} from 'lucide-react';

interface TeamCsvUploaderProps {
  leader: AppUser;
  reservedLogins: Set<string>;
  onConfirmImport: (rows: ParsedTeamRow[]) => void;
  isReimport?: boolean;
  onCancel?: () => void;
  darkMode: boolean;
}

export const TeamCsvUploader: React.FC<TeamCsvUploaderProps> = ({
  leader,
  reservedLogins,
  onConfirmImport,
  isReimport = false,
  onCancel,
  darkMode
}) => {
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedTeamRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setErrors([]);
    setParsedRows([]);

    try {
      const buffer = await file.arrayBuffer();
      let content = new TextDecoder('utf-8').decode(buffer);
      if (content.includes('\uFFFD')) {
        content = new TextDecoder('windows-1252').decode(buffer);
      }
      const result = parseTeamCsv(content, reservedLogins);
      setErrors(result.errors);
      setParsedRows(result.rows);
    } catch (err) {
      console.error('Erro ao ler arquivo CSV:', err);
      setErrors(['Não foi possível ler o arquivo selecionado. Verifique se é um arquivo .csv válido.']);
    }

    if (e.target) {
      e.target.value = '';
    }
  };

  const handleDownloadTemplate = () => {
    const csv = generateTeamCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'modelo_equipe_lider.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div
        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          darkMode ? 'bg-[#262626] border-[#2E2E2E] text-neutral-100' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
        }`}
      >
        <div className="flex items-start gap-3">
          <FileSpreadsheet className="w-6 h-6 text-[#E1261C] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <span className="font-extrabold block text-sm">
              {isReimport ? 'Atualizar Equipe via Arquivo CSV' : 'Importação Obrigatória da Equipe (.CSV)'}
            </span>
            <p className="opacity-90">
              O arquivo <strong>.csv</strong> deve conter <strong>exatamente</strong> as 5 colunas abaixo:
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['Nome', 'Funcao', 'Login', 'Matricula', 'Telefone com DDD'].map(col => (
                <span
                  key={col}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${
                    darkMode ? 'bg-[#1E1E1E] border-[#E1261C]/40 text-red-300' : 'bg-white border-red-200 text-[#B81D15]'
                  }`}
                >
                  {col}
                </span>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="px-3.5 py-2 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shrink-0 transition-colors shadow-xs cursor-pointer self-start sm:self-center"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Baixar Modelo .CSV</span>
        </button>
      </div>

      {/* Upload Dropzone */}
      <label
        className={`border-2 border-dashed rounded-xl p-6 text-center flex flex-col items-center justify-center cursor-pointer transition-all ${
          parsedRows.length > 0 && errors.length === 0
            ? darkMode
              ? 'border-emerald-500/70 bg-emerald-950/20'
              : 'border-emerald-600/70 bg-[#DCFCE7]/50'
            : darkMode
            ? 'border-[#2E2E2E] hover:border-[#E1261C] hover:bg-[#262626]'
            : 'border-[#E5E7EB] hover:border-[#E1261C] hover:bg-red-50/30'
        }`}
      >
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="hidden"
        />
        <Upload
          className={`w-9 h-9 mb-2 ${
            parsedRows.length > 0 && errors.length === 0 ? 'text-emerald-600' : 'text-[#E1261C]'
          }`}
        />
        <span className="font-bold text-sm">
          {fileName ? fileName : 'Clique aqui para anexar o arquivo .CSV'}
        </span>
        <span className={`text-xs mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
          {(leader.funcao || '').toUpperCase().includes('COORD')
            ? `Lista de Supervisores subordinados a ${leader.name} (vinculados por Nome ou Login).`
            : `Lista vinculada exclusivamente a ${leader.name}.`}
        </span>
      </label>

      {/* Validation Errors */}
      {errors.length > 0 && (
        <div
          className={`p-4 rounded-2xl border text-xs space-y-1.5 ${
            darkMode ? 'bg-rose-950/50 border-rose-800 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="font-extrabold flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Erros de Validação no CSV ({errors.length}):</span>
          </div>
          <ul className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {errors.map((err, i) => (
              <li key={i}>• {err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Preview Table */}
      {parsedRows.length > 0 && errors.length === 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{parsedRows.length} colaborador(es) validados e prontos para vincular à sua liderança:</span>
            </span>
          </div>

          <div className="border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-xl overflow-hidden max-h-56 overflow-y-auto text-xs">
            <table className="w-full text-left">
              <thead className={`sticky top-0 ${darkMode ? 'bg-[#262626] text-neutral-300' : 'bg-[#F4F5F7] text-[#1F2937]'}`}>
                <tr>
                  <th className="p-2.5 font-bold">Nome</th>
                  <th className="p-2.5 font-bold">Função</th>
                  <th className="p-2.5 font-bold">Login</th>
                  <th className="p-2.5 font-bold">Matrícula</th>
                  <th className="p-2.5 font-bold">Telefone (DDD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2E2E2E]">
                {parsedRows.map((row, idx) => (
                  <tr key={idx} className={darkMode ? 'hover:bg-[#262626]' : 'hover:bg-[#F4F5F7]'}>
                    <td className="p-2.5 font-bold">{row.name}</td>
                    <td className="p-2.5">{row.funcao}</td>
                    <td className="p-2.5 font-mono text-[#E1261C] dark:text-red-400">{row.login}</td>
                    <td className="p-2.5 font-mono">{row.matricula}</td>
                    <td className="p-2.5 font-mono">
                      {row.phone}{' '}
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-50 dark:bg-[#E1261C]/20 text-[#B81D15] dark:text-red-300">
                        DDD {row.ddd}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
              darkMode ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Cancelar
          </button>
        )}
        <button
          type="button"
          disabled={parsedRows.length === 0 || errors.length > 0}
          onClick={() => onConfirmImport(parsedRows)}
          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {isReimport ? 'Confirmar Atualização da Equipe' : 'Salvar Equipe & Acessar Sistema'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

interface LeaderOnboardingGateProps {
  leader: AppUser;
  needsPasswordChange: boolean;
  needsTeamImport: boolean;
  reservedLogins: Set<string>;
  registeredSupervisors?: AppUser[];
  onUpdatePassword: (leaderId: string, newPin: string) => void;
  onImportTeam: (leaderId: string, rows: ParsedTeamRow[]) => void;
  onLogout: () => void;
  darkMode: boolean;
}

export const LeaderOnboardingGate: React.FC<LeaderOnboardingGateProps> = ({
  leader,
  needsPasswordChange,
  needsTeamImport,
  reservedLogins,
  registeredSupervisors = [],
  onUpdatePassword,
  onImportTeam,
  onLogout,
  darkMode
}) => {
  const isCoord = isCoordinatorUser(leader);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [pinError, setPinError] = useState('');

  const [coordMethod, setCoordMethod] = useState<'select' | 'csv'>('select');
  const [selectedSupIds, setSelectedSupIds] = useState<string[]>([]);
  const [supSearch, setSupSearch] = useState('');

  const filteredSupervisors = useMemo(() => {
    const q = supSearch.trim().toLowerCase();
    const sorted = [...registeredSupervisors].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    if (!q) return sorted;
    return sorted.filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        (s.login || '').toLowerCase().includes(q) ||
        (s.matricula || '').toLowerCase().includes(q)
    );
  }, [registeredSupervisors, supSearch]);

  const toggleSupervisor = (supId: string) => {
    setSelectedSupIds(prev =>
      prev.includes(supId) ? prev.filter(id => id !== supId) : [...prev, supId]
    );
  };

  const handleConfirmSelectedSupervisors = () => {
    const selectedSups = registeredSupervisors.filter(s => selectedSupIds.includes(s.id));
    if (selectedSups.length === 0) return;

    const rows: ParsedTeamRow[] = selectedSups.map(sup => {
      const parsedPhone = extractDddAndPhone(sup.phone || '');
      const fallbackDdd = sup.ddd || 13;
      return {
        name: sup.name,
        funcao: sup.funcao || 'SUP TECNICO II',
        login: sup.login || sup.id.replace(/^leader_/, ''),
        matricula: sup.matricula || sup.id.replace(/^leader_/, ''),
        phone: parsedPhone.valid ? parsedPhone.formatted : `(${fallbackDdd}) 90000-0000`,
        ddd: parsedPhone.valid ? parsedPhone.ddd : fallbackDdd
      };
    });

    onImportTeam(leader.id, rows);
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');

    const cleanNew = newPin.trim();
    const cleanConfirm = confirmPin.trim();

    if (cleanNew.length < 4) {
      setPinError('A nova senha pessoal deve ter no mínimo 4 caracteres.');
      return;
    }

    if (cleanNew === '1234' || cleanNew === leader.pin || (leader.defaultPin && cleanNew === leader.defaultPin)) {
      setPinError('Crie uma nova senha/PIN pessoal diferente do PIN inicial padrão (1234).');
      return;
    }

    if (cleanNew !== cleanConfirm) {
      setPinError('A confirmação da senha não coincide.');
      return;
    }

    onUpdatePassword(leader.id, cleanNew);
    setNewPin('');
    setConfirmPin('');
  };

  return (
    <div
      className={`min-h-screen flex items-center justify-center p-4 ${
        darkMode ? 'dark bg-[#121212] text-neutral-100' : 'bg-[#F4F5F7] text-[#1F2937]'
      }`}
    >
      <div
        className={`w-full ${
          needsPasswordChange ? 'max-w-md' : 'max-w-3xl'
        } rounded-2xl shadow-2xl border overflow-hidden ${
          darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E]' : 'bg-white border-[#E5E7EB]'
        }`}
      >
        {/* Top Banner */}
        <div className="bg-gradient-to-r from-[#E1261C] to-[#B81D15] p-6 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              {needsPasswordChange ? (
                <KeyRound className="w-6 h-6 text-white" />
              ) : (
                <Users className="w-6 h-6 text-white" />
              )}
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-100 block">
                {needsPasswordChange ? 'Etapa 1 de 2 • Primeiro Acesso' : 'Etapa 2 de 2 • Vinculação de Equipe'}
              </span>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                {needsPasswordChange
                  ? 'Defina sua Nova Senha Pessoal'
                  : isCoord
                  ? 'Vincule seus Supervisores'
                  : 'Importe sua Equipe via CSV'}
              </h2>
              <p className="text-xs text-red-100">
                Líder: <strong>{leader.name}</strong> ({leader.login})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-1.5 rounded-xl bg-black/20 hover:bg-black/30 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            title="Sair"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {needsPasswordChange ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  darkMode ? 'bg-amber-950/40 border-amber-800 text-amber-200' : 'bg-[#FEF3C7] border-amber-300 text-[#92400E]'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <div>
                  <strong className="block font-bold">Troca de Senha Obrigatória</strong>
                  <span>
                    Você acessou com a senha padrão definida pelo Administrador. Cadastre sua nova senha pessoal para liberar o carregamento da sua equipe.
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                  Nova Senha Pessoal
                </label>
                <div className="relative">
                  <input
                    type={showPins ? 'text' : 'password'}
                    value={newPin}
                    onChange={e => {
                      setNewPin(e.target.value);
                      setPinError('');
                    }}
                    placeholder="Mínimo 4 caracteres"
                    className={`w-full text-sm font-bold rounded-xl px-3.5 py-3 pr-10 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                      darkMode ? 'bg-[#262626] border-[#2E2E2E] text-white' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
                    }`}
                    autoFocus
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPins(prev => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] p-1 cursor-pointer"
                  >
                    {showPins ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                  Confirmar Nova Senha
                </label>
                <input
                  type={showPins ? 'text' : 'password'}
                  value={confirmPin}
                  onChange={e => {
                    setConfirmPin(e.target.value);
                    setPinError('');
                  }}
                  placeholder="Repita a nova senha"
                  className={`w-full text-sm font-bold rounded-xl px-3.5 py-3 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                    darkMode ? 'bg-[#262626] border-[#2E2E2E] text-white' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
                  }`}
                  required
                />
              </div>

              {pinError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-[#B81D15] dark:text-red-300 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#E1261C] shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-[#E1261C] hover:bg-[#B81D15] text-white font-extrabold rounded-xl text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Salvar Nova Senha &amp; Continuar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : needsTeamImport ? (
            isCoord ? (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F5F7] dark:bg-[#141414] rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E]">
                  <button
                    type="button"
                    onClick={() => setCoordMethod('select')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      coordMethod === 'select'
                        ? 'bg-white dark:bg-[#262626] text-[#E1261C] dark:text-white shadow-xs border border-[#E5E7EB] dark:border-[#3A3A3A]'
                        : 'text-[#6B7280] dark:text-neutral-400 hover:text-[#1F2937] dark:hover:text-white'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>Selecionar Supervisores Cadastrados ({registeredSupervisors.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoordMethod('csv')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      coordMethod === 'csv'
                        ? 'bg-white dark:bg-[#262626] text-[#E1261C] dark:text-white shadow-xs border border-[#E5E7EB] dark:border-[#3A3A3A]'
                        : 'text-[#6B7280] dark:text-neutral-400 hover:text-[#1F2937] dark:hover:text-white'
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>Importar via Planilha .CSV</span>
                  </button>
                </div>

                {coordMethod === 'select' ? (
                  <div className="space-y-4">
                    <div
                      className={`p-4 rounded-xl border text-xs ${
                        darkMode ? 'bg-[#262626] border-[#2E2E2E] text-neutral-200' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
                      }`}
                    >
                      <strong className="block font-extrabold text-sm mb-1">
                        Adicione os Supervisores da sua Coordenação
                      </strong>
                      <p className="opacity-90">
                        Selecione abaixo os Supervisores que trabalham com você. Eles entrarão na sua escala direta de supervisores e liberarão a visualização das equipes e técnicos de cada um.
                      </p>
                    </div>

                    {registeredSupervisors.length === 0 ? (
                      <div className="p-8 text-center border-2 border-dashed rounded-xl border-[#E5E7EB] dark:border-[#2E2E2E] text-[#6B7280] space-y-2">
                        <Users className="w-10 h-10 mx-auto opacity-40" />
                        <p className="text-sm font-bold text-[#1F2937] dark:text-neutral-200">
                          Nenhum Supervisor cadastrado pelo Administrador ainda
                        </p>
                        <p className="text-xs">
                          Solicite ao Administrador o cadastro dos Supervisores ou utilize a aba <strong>Importar via Planilha .CSV</strong>.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={supSearch}
                            onChange={e => setSupSearch(e.target.value)}
                            placeholder="Buscar supervisor por nome, login ou matrícula..."
                            className={`w-full text-xs font-semibold rounded-xl pl-9 pr-3.5 py-2.5 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                              darkMode
                                ? 'bg-[#262626] border-[#2E2E2E] text-white placeholder-neutral-500'
                                : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937] placeholder-[#6B7280]'
                            }`}
                          />
                        </div>

                        <div className="border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-xl max-h-64 overflow-y-auto divide-y divide-[#E5E7EB] dark:divide-[#2E2E2E]">
                          {filteredSupervisors.map(sup => {
                            const checked = selectedSupIds.includes(sup.id);
                            return (
                              <label
                                key={sup.id}
                                className={`flex items-center justify-between gap-3 p-3 cursor-pointer transition-colors ${
                                  checked
                                    ? darkMode
                                      ? 'bg-[#E1261C]/15'
                                      : 'bg-red-50/70'
                                    : darkMode
                                    ? 'hover:bg-[#262626]'
                                    : 'hover:bg-[#F4F5F7]'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleSupervisor(sup.id)}
                                    className="w-4 h-4 accent-[#E1261C] rounded cursor-pointer shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <span className="font-bold text-xs block truncate">{sup.name}</span>
                                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#6B7280] dark:text-neutral-400">
                                      <span>{sup.funcao || 'SUP'}</span>
                                      {sup.login && <span className="font-mono text-[#E1261C] dark:text-red-400">@{sup.login}</span>}
                                      {sup.matricula && <span className="font-mono">Mat: {sup.matricula}</span>}
                                      {sup.phone && <span className="font-mono">{sup.phone}</span>}
                                    </div>
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2">
                      <span className="text-xs font-bold text-[#6B7280] dark:text-neutral-300">
                        {selectedSupIds.length} supervisor(es) selecionado(s)
                      </span>
                      <button
                        type="button"
                        disabled={selectedSupIds.length === 0}
                        onClick={handleConfirmSelectedSupervisors}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirmar Supervisores &amp; Acessar Sistema</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <TeamCsvUploader
                    leader={leader}
                    reservedLogins={reservedLogins}
                    onConfirmImport={rows => onImportTeam(leader.id, rows)}
                    darkMode={darkMode}
                  />
                )}
              </div>
            ) : (
              <TeamCsvUploader
                leader={leader}
                reservedLogins={reservedLogins}
                onConfirmImport={rows => onImportTeam(leader.id, rows)}
                darkMode={darkMode}
              />
            )
          ) : null}
        </div>
      </div>
    </div>
  );
};

interface TeamCsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  leader: AppUser;
  reservedLogins: Set<string>;
  onConfirmImport: (rows: ParsedTeamRow[]) => void;
  darkMode: boolean;
}

export const TeamCsvImportModal: React.FC<TeamCsvImportModalProps> = ({
  isOpen,
  onClose,
  leader,
  reservedLogins,
  onConfirmImport,
  darkMode
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        className={`w-full max-w-3xl rounded-2xl shadow-2xl border overflow-hidden ${
          darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-neutral-100' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
        }`}
      >
        <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#E1261C]" />
            <div>
              <h3 className="font-extrabold text-base">Reimportar / Atualizar Equipe (.CSV)</h3>
              <p className="text-[11px] text-[#6B7280] dark:text-neutral-400">
                Destino: <strong>{leader.name}</strong> ({leader.funcao || 'Líder'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto">
          <TeamCsvUploader
            leader={leader}
            reservedLogins={reservedLogins}
            isReimport={true}
            onCancel={onClose}
            onConfirmImport={rows => {
              onConfirmImport(rows);
              onClose();
            }}
            darkMode={darkMode}
          />
        </div>
      </div>
    </div>
  );
};
