export type IntegrationTokenStatusDto =
  | { configured: false; issued_at: null }
  | { configured: true; issued_at: string };

export type IntegrationTokenIssueDto = {
  token: string;
  issued_at: string;
};
