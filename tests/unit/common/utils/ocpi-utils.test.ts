import {
  extractToken,
  getPrimaryRole,
  toContextRoles,
} from '/opt/nodejs/utils/ocpi-utils';
import { OCPICredentialRole } from '/opt/nodejs/modules/ocpi-credentials/ocpi-credentials.model';

describe('toContextRoles', () => {
  it('keeps every role with an uppercased party and its partnerId', () => {
    const roles = [
      {
        role: 'CPO',
        party_id: 'abc',
        country_code: 'ch',
        business_details: { name: 'A' },
      },
      {
        role: 'CPO',
        party_id: 'DEF',
        country_code: 'CH',
        business_details: { name: 'D' },
      },
    ] as OCPICredentialRole[];

    expect(toContextRoles(roles)).toEqual([
      {
        role: 'CPO',
        country_code: 'CH',
        party_id: 'ABC',
        partnerId: 'CPO-ABC-CH',
      },
      {
        role: 'CPO',
        country_code: 'CH',
        party_id: 'DEF',
        partnerId: 'CPO-DEF-CH',
      },
    ]);
  });

  it('returns an empty list without roles', () => {
    expect(toContextRoles(undefined)).toEqual([]);
  });
});

describe('test extractToken', () => {
  it('should return null if no header is provided', () => {
    expect(extractToken()).toBeNull();
    expect(extractToken(undefined)).toBeNull();
  });

  it('should return null if header does not match pattern', () => {
    expect(extractToken('Bearer abc123')).toBeNull();
    expect(extractToken('Token')).toBeNull();
    expect(extractToken('')).toBeNull();
  });

  it('should extract token correctly', () => {
    expect(extractToken('Token abc123')).toBe('abc123');
  });

  it('should be case insensitive', () => {
    expect(extractToken('token abc123')).toBe('abc123');
    expect(extractToken('TOKEN abc123')).toBe('abc123');
  });

  it('should trim whitespace around token', () => {
    expect(extractToken('Token    abc123   ')).toBe('abc123');
  });
});

describe('test getPrimaryRole', () => {
  it('returns the CPO role when present', () => {
    const roles: OCPICredentialRole[] = [
      {
        role: 'EMSP',
        party_id: 'ABC',
        country_code: 'DE',
        business_details: { name: 'Test EMSP' },
      },
      {
        role: 'CPO',
        party_id: 'XYZ',
        country_code: 'CH',
        business_details: { name: 'Test CPO' },
      },
    ];
    expect(getPrimaryRole(roles)).toEqual(roles[1]);
  });

  it('falls back to the first role when no CPO exists', () => {
    const roles: OCPICredentialRole[] = [
      {
        role: 'EMSP',
        party_id: 'ABC',
        country_code: 'DE',
        business_details: { name: 'Test EMSP' },
      },
    ];
    expect(getPrimaryRole(roles)).toEqual(roles[0]);
  });

  it('returns undefined when roles array is empty', () => {
    expect(getPrimaryRole([])).toBeUndefined();
  });
});
