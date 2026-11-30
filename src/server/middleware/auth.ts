import type { Request, Response, NextFunction } from 'express';
import { and, eq } from 'drizzle-orm';
import {
  createSupabaseAdminClient,
  getMissingServerSupabaseEnvVars,
} from '../../lib/supabase/server.ts';
import { getDb, getMissingDatabaseEnvVars } from '../../db/index.ts';
import { businesses, businessMembers } from '../../db/schema.ts';
import { ensureUserProfile } from '../services/profileService.ts';
import { formatSafeDatabaseLog, toPublicDatabaseErrorMessage } from '../utils/pgError.ts';

export type BusinessRole = 'owner' | 'manager' | 'employee' | 'staff';

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  accessToken: string;
  businessId: string | null;
  role: BusinessRole | null;
}

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthContext;
    }
  }
}

export function assertBusinessAccess(
  recordBusinessId: string | null | undefined,
  authenticatedBusinessId: string | null | undefined,
): void {
  if (!authenticatedBusinessId) {
    const err = new Error('No active business workspace found for this user.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  if (!recordBusinessId || recordBusinessId !== authenticatedBusinessId) {
    const err = new Error('Forbidden: You do not have access to another business’s records.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
}

export function hasAllowedRole(
  role: BusinessRole | null | undefined,
  allowedRoles: BusinessRole[],
): boolean {
  if (!role) return false;
  return allowedRoles.includes(role);
}

/**
 * Verifies Supabase JWT token on every protected API request.
 * Never trusts client-supplied user IDs or mock headers.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const missingSupabase = getMissingServerSupabaseEnvVars();
  const missingDb = getMissingDatabaseEnvVars();

  if (missingSupabase.length > 0 || missingDb.length > 0) {
    return res.status(503).json({
      error: 'Backend authentication or database is not fully configured yet.',
      missingEnvVars: [...missingSupabase, ...missingDb],
      howToConfigure:
        'Add the missing environment variables in AI Studio Settings > Secrets (or .env locally) and run database migrations.',
    });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in to access this resource.',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Invalid Bearer token.' });
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const {
      data: { user },
      error,
    } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({
        error: 'Session expired or invalid. Please sign in again.',
      });
    }

    const db = getDb();

    // Ensure profile row exists in PostgreSQL (select-first, explicit optional values, RLS-safe)
    const resolvedFullName =
      (user.user_metadata?.full_name as string | undefined) ||
      (user.user_metadata?.name as string | undefined) ||
      '';
    const resolvedAvatarUrl =
      (user.user_metadata?.avatar_url as string | undefined) || null;

    await ensureUserProfile({
      userId: user.id,
      email: user.email ?? '',
      fullName: resolvedFullName,
      avatarUrl: resolvedAvatarUrl,
    });

    const requestedBusinessId = req.header('x-business-id')?.trim();

    let resolvedBusinessId: string | null = null;
    let resolvedRole: BusinessRole | null = null;

    if (requestedBusinessId) {
      const [membership] = await db
        .select()
        .from(businessMembers)
        .where(
          and(
            eq(businessMembers.userId, user.id),
            eq(businessMembers.businessId, requestedBusinessId),
            eq(businessMembers.invitationStatus, 'active'),
          ),
        )
        .limit(1);

      if (membership) {
        resolvedBusinessId = membership.businessId;
        resolvedRole = membership.role as BusinessRole;
      } else {
        const [owned] = await db
          .select()
          .from(businesses)
          .where(and(eq(businesses.id, requestedBusinessId), eq(businesses.ownerId, user.id)))
          .limit(1);

        if (!owned) {
          return res.status(403).json({
            error: 'Forbidden: You do not belong to the requested business.',
          });
        }
        resolvedBusinessId = owned.id;
        resolvedRole = 'owner';
      }
    } else {
      const [firstMembership] = await db
        .select()
        .from(businessMembers)
        .where(
          and(
            eq(businessMembers.userId, user.id),
            eq(businessMembers.invitationStatus, 'active'),
          ),
        )
        .limit(1);

      if (firstMembership) {
        resolvedBusinessId = firstMembership.businessId;
        resolvedRole = firstMembership.role as BusinessRole;
      } else {
        const [firstOwned] = await db
          .select()
          .from(businesses)
          .where(eq(businesses.ownerId, user.id))
          .limit(1);
        if (firstOwned) {
          resolvedBusinessId = firstOwned.id;
          resolvedRole = 'owner';
        }
      }
    }

    req.authContext = {
      userId: user.id,
      email: user.email ?? '',
      fullName:
        (user.user_metadata?.full_name as string | undefined) ||
        (user.user_metadata?.name as string | undefined) ||
        user.email?.split('@')[0] ||
        'Entrepreneur',
      accessToken: token,
      businessId: resolvedBusinessId,
      role: resolvedRole,
    };

    return next();
  } catch (err) {
    const pg = formatSafeDatabaseLog('requireAuth', err);
    return res.status(500).json({
      error: toPublicDatabaseErrorMessage(err),
      code: pg.code,
    });
  }
}

export function requireBusinessRole(
  allowedRoles: BusinessRole[] = ['owner', 'manager', 'employee', 'staff'],
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ctx = req.authContext;
    if (!ctx) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!ctx.businessId || !ctx.role) {
      return res.status(403).json({
        error: 'No business workspace found. Complete business onboarding first.',
        code: 'NO_BUSINESS',
      });
    }
    if (!hasAllowedRole(ctx.role, allowedRoles)) {
      return res.status(403).json({
        error: `Forbidden: Role "${ctx.role}" does not have permission for this action.`,
      });
    }
    return next();
  };
}
