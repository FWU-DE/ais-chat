import type { FederalState } from '@shared/db/schema';
import type { FederalStateId } from '@shared/federal-states/federal-state-names';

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
