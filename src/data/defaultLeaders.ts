import { AppUser, Technician } from '../types';

export const ADMIN_USER: AppUser = {
  id: 'admin',
  name: 'ROSEMIRO DE ALMEIDA SILVA',
  funcao: 'ADMIN',
  login: 'admin',
  role: 'admin',
  pin: '1638361983',
  primeiro_acesso: false,
  isFirstLogin: false,
  active: true
};

export const LEGACY_DEFAULT_LEADER_IDS = new Set<string>([
  'leader_william.rosalini.laiate',
  'leader_jefferson.wanderson.de.oliveira',
  'leader_gustavo.cesar.cadorim.ferreira',
  'leader_jozadac.xavier.de.menezes.junior',
  'leader_felipe.martins.da.silva',
  'leader_daniel.lopes.da.rocha',
  'leader_nathan.da.silva.amancio',
  'leader_rodolfo.onofre.da.silva',
  'leader_vagner.luis.aureliano',
  'leader_vinicius.guideli.ficiano',
  'leader_leandro.souza.amorim',
  'leader_regis.santos.lacerda',
  'leader_gustavo.pescinelli.da.silva',
  'leader_thiago.almagro.squinello',
  'leader_jose.luiz.cayres.junior',
  'leader_fabio.luiz.siriani.schweter.junior',
  'leader_richard.barbosa'
]);

export const DEFAULT_LEADERS: AppUser[] = [];

export const DEFAULT_LEADER_MAP: Record<string, AppUser> = {};

export const DEFAULT_MANAGEMENT_ORDER: string[] = [ADMIN_USER.id];

export const COORD_ALL_SUPERVISORS_SCOPE = '__ALL_SUPERVISORS__';

export function normalizeHierarchyText(value?: string | null): string {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function compactHierarchyKey(value?: string | null): string {
  return normalizeHierarchyText(value).replace(/[^a-z0-9]/g, '');
}

function stripLeadingZeros(value?: string | null): string {
  const norm = normalizeHierarchyText(value);
  return norm.replace(/^0+/, '') || norm;
}

function stripPrepositions(value: string): string {
  return value
    .split(' ')
    .filter(token => token && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(token))
    .join(' ');
}

export const ALL_FUNCAO_PRESETS = [
  'Técnico campo',
  'Auxiliar',
  'Técnico remoto',
  'Coordenador',
  'Supervisor'
] as const;

export function isCoordinatorFuncao(funcao?: string | null): boolean {
  return normalizeHierarchyText(funcao).includes('coord');
}

export function isSupervisorFuncao(funcao?: string | null): boolean {
  return normalizeHierarchyText(funcao).includes('sup');
}

export function isLeadershipFuncao(funcao?: string | null): boolean {
  return isCoordinatorFuncao(funcao) || isSupervisorFuncao(funcao);
}

export function isCoordinatorUser(user?: Pick<AppUser, 'role' | 'funcao'> | null): boolean {
  if (!user || user.role !== 'leader') return false;
  return isCoordinatorFuncao(user.funcao);
}

export function isSupervisorUser(user?: Pick<AppUser, 'role' | 'funcao'> | null): boolean {
  if (!user || user.role !== 'leader') return false;
  return isSupervisorFuncao(user.funcao);
}

export interface LinkedSupervisorMatch {
  supervisor: AppUser;
  rowTech: Technician;
}

export function resolveLinkedSupervisors(
  coordId: string,
  allTechnicians: Technician[],
  leaders: AppUser[]
): LinkedSupervisorMatch[] {
  const coordRows = allTechnicians.filter(t => {
    if (t.active === false) return false;
    return normalizeHierarchyText(t.leaderId) === normalizeHierarchyText(coordId);
  });
  if (coordRows.length === 0) return [];

  const candidateSupervisors = leaders.filter(
    l => l.role === 'leader' && l.id !== coordId && l.active !== false && (isSupervisorUser(l) || !isCoordinatorUser(l))
  );

  const byLogin = new Map<string, AppUser>();
  const byMatricula = new Map<string, AppUser>();
  const byName = new Map<string, AppUser>();
  const byNoPrepName = new Map<string, AppUser>();
  const byCompact = new Map<string, AppUser>();

  const supervisorTokens = candidateSupervisors.map(sup => ({
    sup,
    tokens: stripPrepositions(normalizeHierarchyText(sup.name)).split(' ').filter(t => t.length >= 2)
  }));

  candidateSupervisors.forEach(sup => {
    if (sup.login) {
      const cleanLogin = normalizeHierarchyText(sup.login);
      byLogin.set(cleanLogin, sup);
      const prefix = cleanLogin.split('@')[0];
      if (prefix && !byLogin.has(prefix)) byLogin.set(prefix, sup);
      const compactLogin = compactHierarchyKey(sup.login);
      if (compactLogin && !byCompact.has(compactLogin)) byCompact.set(compactLogin, sup);
    }

    if (sup.matricula) {
      const cleanMat = normalizeHierarchyText(sup.matricula);
      if (cleanMat) {
        byMatricula.set(cleanMat, sup);
        byMatricula.set(stripLeadingZeros(cleanMat), sup);
      }
    }

    const norm = normalizeHierarchyText(sup.name);
    if (norm) {
      byName.set(norm, sup);
      const noPrep = stripPrepositions(norm);
      if (noPrep && !byNoPrepName.has(noPrep)) byNoPrepName.set(noPrep, sup);
      const compactName = compactHierarchyKey(norm);
      if (compactName && !byCompact.has(compactName)) byCompact.set(compactName, sup);
    }
  });

  const matched: LinkedSupervisorMatch[] = [];
  const seenSupIds = new Set<string>();

  for (const row of coordRows) {
    const rowLogin = normalizeHierarchyText(row.login);
    const rowLoginPrefix = rowLogin.split('@')[0];
    const rowCompactLogin = compactHierarchyKey(row.login);
    const rowMat = normalizeHierarchyText(row.matricula);
    const rowMatNoZeros = stripLeadingZeros(row.matricula);
    const rowName = normalizeHierarchyText(row.name);
    const rowNoPrep = stripPrepositions(rowName);
    const rowCompactName = compactHierarchyKey(row.name);

    let sup =
      (rowLogin ? byLogin.get(rowLogin) : undefined) ||
      (rowLoginPrefix ? byLogin.get(rowLoginPrefix) : undefined) ||
      (rowCompactLogin ? byCompact.get(rowCompactLogin) : undefined) ||
      (rowMat ? byMatricula.get(rowMat) || byMatricula.get(rowMatNoZeros) : undefined) ||
      (rowName ? byName.get(rowName) : undefined) ||
      (rowNoPrep ? byNoPrepName.get(rowNoPrep) : undefined) ||
      (rowCompactName ? byCompact.get(rowCompactName) : undefined);

    // Unambiguous token fallback (e.g. "Felipe Martins" matching "FELIPE MARTINS DA SILVA")
    if (!sup && rowNoPrep) {
      const rowTokens = rowNoPrep.split(' ').filter(t => t.length >= 2);
      if (rowTokens.length >= 2) {
        const tokenMatches = supervisorTokens.filter(entry =>
          rowTokens.every(rt => entry.tokens.includes(rt)) ||
          (entry.tokens.length >= 2 && entry.tokens.every(st => rowTokens.includes(st)))
        );
        if (tokenMatches.length === 1) {
          sup = tokenMatches[0].sup;
        }
      }
    }

    if (sup && !seenSupIds.has(sup.id)) {
      seenSupIds.add(sup.id);
      matched.push({ supervisor: sup, rowTech: row });
    }
  }

  return matched.sort((a, b) => a.supervisor.name.localeCompare(b.supervisor.name, 'pt-BR'));
}
