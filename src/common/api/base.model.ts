export interface OCPIResponse<T> {
  data?: T;
  status_code: number;
  status_message?: string;
  timestamp: string;
}

// One entry of the registration's `roles`, as the Lambda authorizer passes it on.
export interface OCPIContextRole {
  role: string;
  country_code: string;
  party_id: string;
}

// Auth context the handlers get from withVersionCheck. The authorizer sends
// `roles` as a JSON string; withVersionCheck parses it.
export interface OCPIAuthorizerContext {
  isBootstrap: boolean;
  secretRef?: string;
  credentialPk?: string;
  roles: OCPIContextRole[];
}
