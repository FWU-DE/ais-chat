function getStringClaim(claims: Record<string, unknown>, key: string): string | undefined {
  const value = claims[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** Returns "Nachname, Vorname", falling back to the email address. */
export function getAdminDisplayNameFromClaims(claims: Record<string, unknown>): string | undefined {
  const firstName = getStringClaim(claims, 'given_name');
  const lastName = getStringClaim(claims, 'family_name');
  if (firstName && lastName) {
    return `${lastName}, ${firstName}`;
  }
  return getStringClaim(claims, 'email');
}
