import { OCPIContextRole } from '/opt/nodejs/api/base.model';
import { OCPICredentialRole } from '/opt/nodejs/modules/ocpi-credentials/ocpi-credentials.model';

export { validateCredentialsPayload } from '/opt/nodejs/utils/ocpi-guards';

/**
 * The roles of a registration as the authorizer passes them on: only the
 * identifiers (no business_details), country_code and party_id uppercased like
 * the path parameters, plus a partnerId for logs.
 */
export const toContextRoles = (
  roles: OCPICredentialRole[] | undefined,
): OCPIContextRole[] =>
  (roles ?? []).map((r) => {
    const country_code = (r.country_code ?? '').toUpperCase();
    const party_id = (r.party_id ?? '').toUpperCase();
    return {
      role: r.role,
      country_code,
      party_id,
      partnerId: `${r.role}-${party_id}-${country_code}`,
    };
  });

export const extractToken = (authHeader?: string): string | null => {
  if (!authHeader) {
    return null;
  }

  const match = authHeader.match(/^Token\s+(.+)$/i);
  if (!match) {
    return null;
  }

  return match[1].trim();
};

/**
 * Resolves the primary OCPI role from a credentials payload.
 * Prefers CPO and falls back to the first available role.
 */
export const getPrimaryRole = (
  roles: OCPICredentialRole[],
): OCPICredentialRole => {
  return roles?.find((role) => role.role === 'CPO') ?? roles?.[0];
};
