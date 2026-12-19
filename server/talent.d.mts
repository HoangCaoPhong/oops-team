/** Body of POST /api/talent-search. Every field is optional. */
export interface TalentSearchRequest {
  query?: string;
  location?: string;
  skills?: string[];
  anySkills?: string[];
  page?: number;
}

export interface TalentCandidate {
  handle: string;
  name: string;
  location: string;
  skills: string[];
  results: { title: string; result: string; year: number }[];
}

export interface TalentSearchResult {
  candidates: TalentCandidate[];
  total: number;
  page: number;
  pageSize: number;
}

interface TalentIdentity {
  subject: string;
  organization: string;
  expiresAt: number;
  authenticated: boolean;
  authorized: boolean;
  originVerified: boolean;
}

export function fold(value: string): string;
export function searchTerms(value: string): string[];
export function matchesTerm(tokens: string[], term: string): boolean;
export function handleTalentSearchRequest(request: Request): Promise<Response>;
export function serveTalentSearch(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void>;

export function createTalentSearchHandlers(options?: {
  enabled: boolean;
  verify: (
    request: Request | import('node:http').IncomingMessage,
    signal: AbortSignal,
    bodySha256: string,
  ) => TalentIdentity | null | Promise<TalentIdentity | null>;
  source: {
    list: (scope: {
      organization: string;
      signal: AbortSignal;
    }) => unknown[] | Promise<unknown[]>;
  };
  timeoutMs?: number;
}): {
  handleTalentSearchRequest: typeof handleTalentSearchRequest;
  serveTalentSearch: typeof serveTalentSearch;
};
