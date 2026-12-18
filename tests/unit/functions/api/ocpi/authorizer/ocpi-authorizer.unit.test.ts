jest.mock(
  '../../../../../../src/common/modules/ocpi-credentials/ocpi-credentials.db',
);

import { handler } from '../../../../../../src/functions/api/ocpi/authorizer/ocpi-authorizer';
import { getCredentials } from '/opt/nodejs/modules/ocpi-credentials/ocpi-credentials.db';
import { OCPICredentialItem } from '/opt/nodejs/modules/ocpi-credentials/ocpi-credentials.model';

const mockGetCredentials = getCredentials as jest.MockedFunction<
  typeof getCredentials
>;

const buildEvent = (authorization?: string) =>
  ({ headers: authorization ? { authorization } : {} }) as any;

describe('ocpi-authorizer handler', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('passes all roles of the registration on as a JSON string', async () => {
    mockGetCredentials.mockResolvedValue({
      pk: 'TOKEN#hash',
      sk: 'CREDENTIALS',
      secretRef: 'secret',
      roles: [
        {
          role: 'CPO',
          country_code: 'CH',
          party_id: 'ABC',
          business_details: { name: 'A' },
        },
        {
          role: 'CPO',
          country_code: 'ch',
          party_id: 'def',
          business_details: { name: 'D' },
        },
      ],
    } as unknown as OCPICredentialItem);

    const result = await handler(buildEvent('Token abc'));

    expect(result).toEqual({
      isAuthorized: true,
      context: {
        isBootstrap: false,
        secretRef: 'secret',
        credentialPk: 'TOKEN#hash',
        roles: JSON.stringify([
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
        ]),
      },
    });
  });

  it('denies an unknown token', async () => {
    mockGetCredentials.mockResolvedValue(null);
    expect(await handler(buildEvent('Token nope'))).toEqual({
      isAuthorized: false,
    });
  });

  it('denies a request without token', async () => {
    expect(await handler(buildEvent())).toEqual({ isAuthorized: false });
    expect(mockGetCredentials).not.toHaveBeenCalled();
  });
});
