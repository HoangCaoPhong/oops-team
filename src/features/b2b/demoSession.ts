import type { OrgKind } from '../b2b-plans/orgPlans';

const sessionKey = 'hustly-b2b-demo-session-v1';

export const demoOrgIds: Record<OrgKind, string> = {
  business: 'demo-enterprise',
  organizer: 'demo-organizer',
};

export function readDemoSession(): OrgKind | null {
  try {
    const kind = window.sessionStorage.getItem(sessionKey);
    return kind === 'business' || kind === 'organizer' ? kind : null;
  } catch {
    return null;
  }
}

export function writeDemoSession(kind: OrgKind | null): boolean {
  try {
    if (kind) window.sessionStorage.setItem(sessionKey, kind);
    else window.sessionStorage.removeItem(sessionKey);
    return true;
  } catch {
    return false;
  }
}
