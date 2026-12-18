export interface OCPIResponse<T> {
  data?: T;
  status_code: number;
  status_message?: string;
  timestamp: string;
}

// One entry of the registration's `roles`, as the Lambda authorizer passes it on.
// partnerId (`<role>-<party_id>-<country_code>`) identifies the party in logs.
export interface OCPIContextRole {
  role: string;
  country_code: string;
  party_id: string;
  partnerId: string;
}

// Auth context the handlers get from withVersionCheck. The authorizer sends
// `roles` as a JSON string; withVersionCheck parses it and sets partnerId: the
// partnerId of the role named by the path (country_code/party_id) on the
// Locations and Tariffs routes, otherwise those of all roles.
export interface OCPIAuthorizerContext {
  isBootstrap: boolean;
  partnerId: string;
  secretRef?: string;
  credentialPk?: string;
  roles: OCPIContextRole[];
}
