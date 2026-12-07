import { ForbiddenError } from '@shared/error';
import { describe, expect, it } from 'vitest';

import { verifyReadAccess } from './authorization-service';

const ownerId = 'owner-id';
const reader = { id: 'reader-id', schoolIds: [], federalStateId: 'DE-BY' };

function buildGlobalItem(overrides: Record<string, unknown> = {}) {
  return {
    isSchoolShared: false,
    isCommunityShared: false,
    isGlobal: true,
    hasLinkAccess: false,
    userId: ownerId,
    suspended: false,
    templateFederalStateIds: ['DE-BY'],
    ...overrides,
  };
}

describe('verifyReadAccess for global items', () => {
  it('allows users of a mapped federal state', () => {
    expect(() => verifyReadAccess({ item: buildGlobalItem(), user: reader })).not.toThrow();
  });

  it.each([
    { templateFederalStateIds: ['DE-NW'] },
    { templateFederalStateIds: [] },
    { templateFederalStateIds: undefined },
  ])('denies users of an unmapped federal state ($templateFederalStateIds)', (overrides) => {
    expect(() => verifyReadAccess({ item: buildGlobalItem(overrides), user: reader })).toThrow(
      ForbiddenError,
    );
  });

  it('denies users without a federal state', () => {
    expect(() =>
      verifyReadAccess({ item: buildGlobalItem(), user: { ...reader, federalStateId: null } }),
    ).toThrow(ForbiddenError);
  });

  it('denies suspended items', () => {
    expect(() =>
      verifyReadAccess({ item: buildGlobalItem({ suspended: true }), user: reader }),
    ).toThrow(ForbiddenError);
  });

  it('always allows the owner', () => {
    expect(() =>
      verifyReadAccess({
        item: buildGlobalItem({ templateFederalStateIds: [] }),
        user: { ...reader, id: ownerId },
      }),
    ).not.toThrow();
  });
});
