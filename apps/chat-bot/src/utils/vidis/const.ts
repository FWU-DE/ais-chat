import type { FederalState } from '@shared/db/schema';

export const FEDERAL_STATE_NAMES = {
  'DE-BW': 'Baden-Württemberg',
  'DE-BY': 'Bayern (Freistaat)',
  'DE-BE': 'Berlin',
  'DE-BB': 'Brandenburg',
  'DE-HB': 'Bremen (Hansestadt)',
  'DE-HH': 'Hamburg (Hansestadt)',
  'DE-HE': 'Hessen',
  'DE-MV': 'Mecklenburg-Vorpommern',
  'DE-NI': 'Niedersachsen',
  'DE-NW': 'Nordrhein-Westfalen',
  'DE-RP': 'Rheinland-Pfalz',
  'DE-SL': 'Saarland',
  'DE-SN': 'Sachsen (Freistaat)',
  'DE-ST': 'Sachsen-Anhalt',
  'DE-SH': 'Schleswig-Holstein',
  'DE-TH': 'Thüringen (Freistaat)',
  'DE-TEST': 'Testbundesland',
} satisfies Record<string, string>;

export type FederalStateId = keyof typeof FEDERAL_STATE_NAMES;

export const FEDERAL_STATE_SLUGS = {
  'DE-BW': 'baden-wuerttemberg',
  'DE-BY': 'bavaria',
  'DE-BE': 'berlin',
  'DE-BB': 'brandenburg',
  'DE-HB': 'bremen',
  'DE-HH': 'hamburg',
  'DE-HE': 'hesse',
  'DE-MV': 'mecklenburg-western-pomerania',
  'DE-NI': 'lower-saxony',
  'DE-NW': 'northrhine-westphalia',
  'DE-RP': 'rhineland-palatinate',
  'DE-SL': 'saarland',
  'DE-SN': 'saxony',
  'DE-ST': 'saxony-anhalt',
  'DE-SH': 'schleswig-holstein',
  'DE-TH': 'thuringia',
} satisfies Partial<Record<FederalStateId, FederalState>>;

export function getFederalStateSlugById(federalStateId: string): FederalState | undefined {
  return (FEDERAL_STATE_SLUGS as Record<string, FederalState>)[federalStateId];
}

export function findFederalStateNameById(federalStateId: string): string | undefined {
  return (FEDERAL_STATE_NAMES as Record<string, string>)[federalStateId];
}

export function getFederalStateDisplayName(federalStateId: string) {
  return findFederalStateNameById(federalStateId) ?? 'Unbekanntes Bundesland';
}
