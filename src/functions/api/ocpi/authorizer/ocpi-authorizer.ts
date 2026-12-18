import { APIGatewayRequestAuthorizerEventV2 } from 'aws-lambda';
import { getCredentials } from '/opt/nodejs/modules/ocpi-credentials/ocpi-credentials.db';
import { extractToken, toContextRoles } from '/opt/nodejs/utils/ocpi-utils';

export const handler = async (event: APIGatewayRequestAuthorizerEventV2) => {
  try {
    const authHeader =
      event.headers?.authorization || event.headers?.Authorization;

    const token = extractToken(authHeader);

    if (!token) {
      console.log('Auth attempt failed: empty token');
      return { isAuthorized: false };
    }
    // Lookup credentials
    const item = await getCredentials(token);

    if (!item) {
      console.log('Auth attempt failed:', {
        token: token?.slice(0, 8),
      });
      return { isAuthorized: false };
    }
    // roles as a JSON string: withVersionCheck parses it (ocpi-guards.ts).
    const context = {
      isBootstrap: item.bootstrapToken ?? false,
      secretRef: item.secretRef,
      credentialPk: item.pk,
      roles: JSON.stringify(toContextRoles(item.roles)),
    };

    // Successfully authenticated
    return {
      isAuthorized: true,
      context,
    };
  } catch (err) {
    console.error('Authorizer error:', err);

    return {
      isAuthorized: false,
    };
  }
};
