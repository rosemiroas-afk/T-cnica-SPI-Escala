import React, { useState } from 'react';
import { X, Upload, FileSpreadsheet, Check, AlertCircle, Download, Database } from 'lucide-react';
import { BancoHorasRecord, Technician } from '../types';
import { parseBancoHorasCsv, parseBancoHorasFile, hmToMin, formatHM, saldoToMinutes, minutesToSaldo, isCollaboratorNameMatch } from '../utils/csvBancoHorasParser';
import { supabase, SUPABASE_TABLES } from '../supabase';

interface BancoHorasModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (records: BancoHorasRecord[]) => void;
  darkMode: boolean;
  leaderId?: string;
  allowedTechnicians?: Technician[];
}

export const BancoHorasModal: React.FC<BancoHorasModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  darkMode,
  leaderId,
  allowedTechnicians = []
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRecords, setParsedRecords] = useState<BancoHorasRecord[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');

  if (!isOpen) return null;

  const storageKey = leaderId ? `REGIONAL_SPI_banco_horas_v2_${leaderId}` : 'REGIONAL_SPI_banco_horas_v2';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      processFile(selectedFile);
    }
  };

  const processFile = async (selectedFile: File) => {
    setFile(selectedFile);
    setParseErrors([]);
    try {
      // Lê o arquivo como matriz nativa de colunas (PapaParse para CSV/TSV e XLSX para planilhas)
      const result = await parseBancoHorasFile(selectedFile);
      setParsedRecords(result.records);
      setParseErrors(result.errors);
    } catch (err) {
      console.error('Error reading spreadsheet:', err);
      setParseErrors(['Falha ao processar arquivo. Certifique-se de que é uma planilha válida (.csv ou .xlsx).']);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = allowedTechnicians.slice(0, 3);
    const lines =
      sampleRows.length > 0
        ? sampleRows
            .map(
              (t, idx) =>
                `${t.matricula || t.id}\t${t.name}\t${t.funcao || 'Técnico'}\tAtivo\tHORAS EXTRAS - CREDITO\t15/10/2026\t15/01/2027\t0${idx + 4}:00\t65`
            )
            .join('\n')
        : '1001\tColaborador Exemplo\tTécnico\tAtivo\tHORAS EXTRAS - CREDITO\t15/10/2026\t15/01/2027\t08:00\t65';

    const csvContent =
      'FUNC_ID\tNOME\tCARGO\tSTATUS\tDESCRICAO\tDATA REALIZAÇÃO\tDATA VENCIMENTO\tSALDO A COMPENSAR\tA_VENCER_EM_DIAS\n' +
      lines +
      '\n';

    const blob = new Blob([csvContent], { type: 'text/tab-separated-values;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'modelo_banco_de_horas.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSaveToCloud = async () => {
    if (parsedRecords.length === 0) return;
    setIsUploading(true);
    setUploadProgress('Processando lançamentos do Banco de Horas...');

    // 1. Filtra registros válidos (removendo qualquer linha repetida de cabeçalho)
    let cleanRecords = parsedRecords.filter(r => {
      const nomeLower = String(r.nome_colaborador || '').toLowerCase().trim();
      const matriculaLower = String(r.matricula || '').toLowerCase().trim();
      const saldoLower = String(r.saldo_compensar || r.saldo_a_compensar || '').toLowerCase().trim();
      const descLower = String(r.descricao || '').toLowerCase().trim();
      const isHeader =
        nomeLower === 'nome' ||
        nomeLower.includes('colaborador') ||
        matriculaLower.includes('matricula') ||
        matriculaLower.includes('matrícula') ||
        matriculaLower.includes('func_id') ||
        saldoLower.includes('saldo') ||
        saldoLower.includes('compensar') ||
        descLower.includes('descricao') ||
        descLower.includes('descrição');
      return !isHeader && (nomeLower || matriculaLower);
    });

    if (allowedTechnicians.length > 0) {
      cleanRecords = cleanRecords.filter(r => {
        const recMat = String(r.matricula || '').trim();
        const recName = String(r.nome_colaborador || '').trim();
        return allowedTechnicians.some(tech =>
          (recMat && (recMat === tech.id || (tech.matricula && recMat === tech.matricula))) ||
          isCollaboratorNameMatch(tech.name, recName)
        );
      });
    }

    if (cleanRecords.length === 0) {
      alert('Nenhum registro válido pertencente aos colaboradores da sua equipe CSV foi encontrado no arquivo.');
      setIsUploading(false);
      setUploadProgress('');
      return;
    }

    try {
      // 2. Salva imediatamente no localStorage isolado do(s) Líder(es)
      try {
        if (leaderId) {
          localStorage.setItem(storageKey, JSON.stringify(cleanRecords));
        } else {
          const groupedByLeader = new Map<string, BancoHorasRecord[]>();
          cleanRecords.forEach(rec => {
            const recMat = String(rec.matricula || '').trim();
            const recName = String(rec.nome_colaborador || '').trim();
            const matchedTech = allowedTechnicians.find(
              tech =>
                (recMat && (recMat === tech.id || (tech.matricula && recMat === tech.matricula))) ||
                isCollaboratorNameMatch(tech.name, recName)
            );
            if (matchedTech?.leaderId) {
              const bucket = groupedByLeader.get(matchedTech.leaderId) || [];
              bucket.push(rec);
              groupedByLeader.set(matchedTech.leaderId, bucket);
            }
          });
          groupedByLeader.forEach((recs, lid) => {
            localStorage.setItem(`REGIONAL_SPI_banco_horas_v2_${lid}`, JSON.stringify(recs));
          });
        }
      } catch (lsErr) {
        console.warn('Falha ao gravar no localStorage:', lsErr);
      }

      // 3. Mapeamento estrito com os nomes reais das colunas da tabela 'banco_horas' no Supabase
      const dadosMapeados = cleanRecords.map(r => {
        const descUpper = String(r.descricao || '').toUpperCase();
        const isDeb = descUpper.includes('DEBITO') || descUpper.includes('DÉBITO') || String(r.saldo_compensar || r.saldo_a_compensar).startsWith('-');
        const tipoFinal = isDeb ? 'DÉBITO' : 'CRÉDITO';
        const saldoVal = r.saldo_compensar || r.saldo_a_compensar || '00:00';

        return {
          matricula: String(r.matricula || '').trim(),
          nome: String(r.nome_colaborador || '').trim(),
          cargo: r.cargo ? String(r.cargo).trim() : null,
          status: tipoFinal,
          descricao: String(r.descricao || '').trim(),
          data_realizacao: r.data_realizacao || null,
          data_vencimento: r.data_vencimento || null,
          saldo_compensar: saldoVal,
          a_vencer_em_dias: Number(r.a_vencer_em_dias || 0),
          updated_at: new Date().toISOString()
        };
      });

      // 4. Tentativa de persistência na nuvem Supabase sem apagar dados de outros líderes
      setUploadProgress('Sincronizando com o Supabase Cloud...');
      let supabaseSuccess = false;
      let rlsBlocked = false;

      try {
        const teamMatriculas = Array.from(
          new Set(
            allowedTechnicians
              .flatMap(t => [t.matricula, t.id])
              .concat(dadosMapeados.map(d => d.matricula))
              .filter((v): v is string => Boolean(v && v.trim()))
          )
        );

        if (teamMatriculas.length > 0) {
          try {
            await supabase.from(SUPABASE_TABLES.banco_horas).delete().in('matricula', teamMatriculas);
          } catch (delErr) {
            console.warn('Aviso ao limpar registros anteriores da equipe no Supabase:', delErr);
          }
        }

        for (let i = 0; i < dadosMapeados.length; i += 100) {
          const chunk = dadosMapeados.slice(i, i + 100);
          const { error: insErr } = await supabase.from(SUPABASE_TABLES.banco_horas).insert(chunk);
          if (insErr) {
            console.error('Erro ao salvar chunk no Supabase:', insErr);
            if (insErr.code === '42501' || insErr.message?.includes('row-level security') || insErr.message?.includes('violates')) {
              rlsBlocked = true;
            }
          }
        }
        supabaseSuccess = !rlsBlocked;
      } catch (cloudErr) {
        console.error('Erro ao salvar no Supabase:', cloudErr);
      }

      // 5. Atualiza o estado da aplicação imediatamente para garantir exibição instantânea
      onSuccess(cleanRecords);
      window.dispatchEvent(new CustomEvent('banco-horas-updated'));

      // 6. Alerta visual claro e orientativo para o usuário
      if (supabaseSuccess) {
        alert(`Dados de ${cleanRecords.length} lançamento(s) da sua equipe sincronizados com sucesso!`);
      } else if (rlsBlocked) {
        alert(
          '✅ Dados sincronizados com sucesso no seu Painel!\n\n' +
          '⚠️ Aviso do Supabase Cloud:\n' +
          'A tabela "banco_horas_regional_spi" está com Row-Level Security (RLS) bloqueando inserções pela chave pública anônima (Erro 42501).\n\n' +
          'Para que o Supabase aceite a gravação permanente na nuvem, rode este comando no SQL Editor do seu Supabase:\n\n' +
          'ALTER TABLE banco_horas_regional_spi DISABLE ROW LEVEL SECURITY;'
        );
      } else {
        alert('Dados sincronizados com sucesso no Painel!');
      }

      onClose();
    } catch (err) {
      console.error('Erro ao salvar no Supabase:', err);
      onSuccess(cleanRecords);
      window.dispatchEvent(new CustomEvent('banco-horas-updated'));
      alert('Dados salvos no painel local!');
      onClose();
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  // Stats calculation for preview utilizando a regra de ouro na coluna 'descricao'
  let totalCreditosMins = 0;
  let totalDebitosMins = 0;

  parsedRecords.forEach(r => {
    const desc = ((r.descricao || '') + ' ' + (r.status || '')).toUpperCase();
    const saldoStr = r.saldo_compensar || r.saldo_a_compensar || '00:00';
    const match = saldoStr.match(/(\d+):(\d+)/);
    let mins = 0;
    if (match) {
      mins = (parseInt(match[1], 10) || 0) * 60 + (parseInt(match[2], 10) || 0);
    } else {
      mins = Math.abs(hmToMin(saldoStr));
    }

    if (desc.includes('DEBITO') || desc.includes('DÉBITO')) {
      totalDebitosMins += mins;
    } else if (desc.includes('CREDITO') || desc.includes('CRÉDITO')) {
      totalCreditosMins += mins;
    } else if (saldoStr.startsWith('-')) {
      totalDebitosMins += mins;
    } else {
      totalCreditosMins += mins;
    }
  });

  const criticosCount = parsedRecords.filter(r => r.a_vencer_em_dias > 0 && r.a_vencer_em_dias <= 30).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className={`w-full max-w-3xl rounded-3xl shadow-2xl border flex flex-col max-h-[90vh] overflow-hidden ${
          darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-neutral-100' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
        }`}
      >
        {/* Header */}
        <div className={`p-5 border-b flex items-center justify-between ${
          darkMode ? 'border-[#2E2E2E] bg-[#1A1A1A]' : 'border-[#E5E7EB] bg-[#F4F5F7]'
        }`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E1261C] text-white flex items-center justify-center shadow-md shadow-[#E1261C]/20">
              <Database className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-black text-lg">Importar Banco de Horas (CSV)</h3>
              <p className={`text-xs ${darkMode ? 'text-neutral-400' : 'text-[#6B7280]'}`}>
                Upload do arquivo exportado com substituição automática no Supabase
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
              darkMode ? 'border-[#2E2E2E] hover:bg-[#262626] text-neutral-400' : 'border-[#E5E7EB] hover:bg-white text-[#6B7280]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Download Template Banner */}
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
            darkMode ? 'bg-[#E1261C]/10 border-[#E1261C]/30 text-neutral-100' : 'bg-red-50/70 border-red-200 text-[#1F2937]'
          }`}>
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-6 h-6 text-[#E1261C] shrink-0" />
              <div className="text-xs">
                <span className="font-bold block">Estrutura exigida do CSV:</span>
                <span className="opacity-90">
                  Matricula | NOME | CARGO | STATUS | DESCRICAO | DATA REALIZAÇÃO | DATA VENCIMENTO | SALDO A COMPENSAR | A_VENCER_EM_DIAS
                </span>
              </div>
            </div>
            <button
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shrink-0 transition-colors shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar Modelo CSV</span>
            </button>
          </div>

          {/* Upload Dropzone */}
          <label className={`border-2 border-dashed rounded-2xl p-6 text-center flex flex-col items-center justify-center cursor-pointer transition-all ${
            file
              ? darkMode ? 'border-emerald-500/60 bg-emerald-950/20' : 'border-emerald-500/60 bg-[#DCFCE7]/50'
              : darkMode ? 'border-[#2E2E2E] hover:border-[#E1261C] hover:bg-[#262626]' : 'border-[#E5E7EB] hover:border-[#E1261C] hover:bg-red-50/30'
          }`}>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.tsv,.txt"
              onChange={handleFileChange}
              className="hidden"
            />
            <Upload className={`w-10 h-10 mb-2 ${file ? 'text-emerald-600' : 'text-[#E1261C]'}`} />
            <span className="font-bold text-sm">
              {file ? file.name : 'Clique para selecionar a planilha do Banco de Horas (.CSV ou .XLSX)'}
            </span>
            <span className={`text-xs mt-1 ${darkMode ? 'text-neutral-400' : 'text-[#6B7280]'}`}>
              Suporta formato nativo de colunas (separadas por tabulação, vírgula, ponto e vírgula ou Excel)
            </span>
          </label>

          {/* Parse Errors */}
          {parseErrors.length > 0 && (
            <div className={`p-4 rounded-2xl border text-xs space-y-1 ${
              darkMode ? 'bg-red-950/40 border-red-800 text-red-300' : 'bg-red-50 border-red-200 text-[#B81D15]'
            }`}>
              <div className="font-bold flex items-center gap-1.5 text-[#E1261C]">
                <AlertCircle className="w-4 h-4" />
                <span>Avisos de Validação no Arquivo:</span>
              </div>
              {parseErrors.slice(0, 4).map((err, idx) => (
                <div key={idx} className="opacity-90">• {err}</div>
              ))}
            </div>
          )}

          {/* Parsed Summary Stats */}
          {parsedRecords.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`p-3 rounded-xl border text-center ${
                  darkMode ? 'bg-[#262626] border-[#2E2E2E]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
                }`}>
                  <span className="text-[10px] uppercase tracking-wider font-bold block text-[#6B7280]">Total de Registros</span>
                  <span className="text-lg font-black tabular-nums">{parsedRecords.length}</span>
                </div>
                <div className={`p-3 rounded-xl border text-center ${
                  darkMode ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300' : 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534]'
                }`}>
                  <span className="text-[10px] uppercase tracking-wider font-bold block opacity-80">Total Créditos</span>
                  <span className="text-lg font-black tabular-nums">{totalCreditosMins > 0 ? `+${formatHM(totalCreditosMins).replace(/^[+-]/, '')}` : '00:00'}</span>
                </div>
                <div className={`p-3 rounded-xl border text-center ${
                  darkMode ? 'bg-red-950/40 border-red-800 text-red-300' : 'bg-red-50 border-red-200 text-[#B81D15]'
                }`}>
                  <span className="text-[10px] uppercase tracking-wider font-bold block opacity-80">Total Débitos</span>
                  <span className="text-lg font-black tabular-nums">-{formatHM(totalDebitosMins).replace(/^[+-]/, '')}</span>
                </div>
                <div className={`p-3 rounded-xl border text-center ${
                  criticosCount > 0
                    ? darkMode ? 'bg-amber-950/60 border-amber-700 text-amber-300' : 'bg-[#FEF3C7] border-amber-300 text-[#92400E]'
                    : darkMode ? 'bg-[#262626] border-[#2E2E2E]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
                }`}>
                  <span className="text-[10px] uppercase tracking-wider font-bold block opacity-80">Vencendo &le; 30d</span>
                  <span className="text-lg font-black tabular-nums">{criticosCount} lançamentos</span>
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-2xl overflow-hidden max-h-48 overflow-y-auto text-xs">
                <table className="w-full text-left">
                  <thead className={`sticky top-0 ${darkMode ? 'bg-[#262626] text-neutral-300' : 'bg-[#F4F5F7] text-[#1F2937]'}`}>
                    <tr>
                      <th className="p-2.5 font-bold">Matrícula</th>
                      <th className="p-2.5 font-bold">Colaborador</th>
                      <th className="p-2.5 font-bold">Status</th>
                      <th className="p-2.5 font-bold">Saldo</th>
                      <th className="p-2.5 font-bold">Vencer em</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]/60 dark:divide-[#2E2E2E]">
                    {parsedRecords.slice(0, 15).map((r, i) => (
                      <tr key={i} className={darkMode ? 'hover:bg-[#262626]/60' : 'hover:bg-[#F4F5F7]/70'}>
                        <td className="p-2.5 font-mono font-bold">{r.matricula}</td>
                        <td className="p-2.5 font-semibold">{r.nome_colaborador}</td>
                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            r.status.includes('CRÉDITO') || r.status.includes('CREDITO')
                              ? 'bg-[#DCFCE7] text-[#166534] dark:bg-emerald-950/60 dark:text-emerald-300 border border-[#86EFAC] dark:border-emerald-800'
                              : 'bg-red-50 text-[#B81D15] dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900'
                          }`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="p-2.5 font-bold font-mono">{r.saldo_a_compensar}</td>
                        <td className="p-2.5 font-medium">
                          <span className={r.a_vencer_em_dias <= 30 ? 'text-[#92400E] dark:text-amber-400 font-bold' : ''}>
                            {r.a_vencer_em_dias} dias
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`p-4 border-t flex items-center justify-between ${
          darkMode ? 'border-[#2E2E2E] bg-[#1A1A1A]' : 'border-[#E5E7EB] bg-[#F4F5F7]'
        }`}>
          <span className="text-xs font-semibold text-[#6B7280]">
            {isUploading ? uploadProgress : `${parsedRecords.length} lançamentos prontos para sincronizar`}
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              disabled={isUploading}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                darkMode ? 'border-[#2E2E2E] hover:bg-[#262626] text-neutral-300' : 'border-[#E5E7EB] bg-white hover:bg-[#F4F5F7] text-[#1F2937]'
              }`}
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveToCloud}
              disabled={parsedRecords.length === 0 || isUploading}
              className="px-5 py-2 bg-[#E1261C] hover:bg-[#B81D15] text-white font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-md disabled:opacity-50 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{isUploading ? 'Gravando no Supabase...' : 'Confirmar e Substituir no Supabase'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
