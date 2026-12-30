import type { NextFunction, Request, Response } from 'express';
import type { JsonFileStore } from '../store.ts';
import type { User } from '../types.ts';

declare global {
  namespace Express {
    interface Request {
      user?: User;
      sessionToken?: string;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export function createAuthMiddleware(store: JsonFileStore) {
  function requireAuth(req: Request, res: Response, next: NextFunction): void {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'Authentication required. Please sign in to access EDMO 360 Campaign Planner.',
      });
      return;
    }

    const user = store.getUserByToken(token);
    if (!user) {
      res.status(401).json({
        error: 'Session is invalid or expired. Please sign in again.',
      });
      return;
    }

    req.user = user;
    req.sessionToken = token;
    next();
  }

  function requireMarketingRole(req: Request, res: Response, next: NextFunction): void {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (user.role !== 'marketing') {
      store.logAudit({
        campaignId: typeof req.params.id === 'string' ? req.params.id : null,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'access.denied',
        summary: `Blocked ${req.method} ${req.originalUrl} for role "${user.role}".`,
      });
      res.status(403).json({
        error:
          'Access denied. Admissions advisors cannot use the Campaign Planner through the UI or API.',
        role: user.role,
      });
      return;
    }

    next();
  }

  return { requireAuth, requireMarketingRole };
}
