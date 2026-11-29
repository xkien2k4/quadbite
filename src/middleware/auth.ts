import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { roles, users } from '../db/schema.ts';
import { ensureSeeded, getUserWithRoleById } from '../db/seed.ts';

const JWT_SECRET = process.env.JWT_SECRET || 'quadbite-secure-jwt-secret-2026';

export interface AuthUser {
  id: number;
  uid: string;
  username: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  roleId: number;
  roleCode: string;
  roleName: string;
  permissions: string[] | null;
}

export interface AuthRequest extends Request {
  authUser?: AuthUser;
}

export function signLocalToken(userId: number, roleCode: string): string {
  return jwt.sign({ userId, roleCode }, JWT_SECRET, { expiresIn: '7d' });
}

async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  await ensureSeeded();

  // 1. Try local JWT verification first
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId?: number };
    if (decoded?.userId) {
      const user = await getUserWithRoleById(decoded.userId);
      if (user && user.isActive) return user;
      return null;
    }
  } catch {
    // Not a local JWT; fall through to Firebase ID Token verification
  }

  // 2. Try Firebase ID Token verification
  try {
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    const firebaseUid = decodedFirebase.uid;
    const email = decodedFirebase.email || `${firebaseUid}@firebase.local`;
    const fullName = decodedFirebase.name || email.split('@')[0] || 'Khách hàng';
    const avatarUrl = decodedFirebase.picture || '';

    // Check existing by uid or email
    const existingByUid = await db.select().from(users).where(eq(users.uid, firebaseUid)).limit(1);
    if (existingByUid[0]) {
      const u = await getUserWithRoleById(existingByUid[0].id);
      return u && u.isActive ? u : null;
    }

    const existingByEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existingByEmail[0]) {
      await db
        .update(users)
        .set({ uid: firebaseUid, avatarUrl: avatarUrl || existingByEmail[0].avatarUrl, updatedAt: new Date() })
        .where(eq(users.id, existingByEmail[0].id));
      const u = await getUserWithRoleById(existingByEmail[0].id);
      return u && u.isActive ? u : null;
    }

    // Create new customer user safely via upsert
    const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'customer')).limit(1);
    if (!customerRole) return null;

    const baseUsername = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || 'user';
    const uniqueUsername = `${baseUsername}_${firebaseUid.slice(0, 6)}`;

    const [created] = await db
      .insert(users)
      .values({
        uid: firebaseUid,
        username: uniqueUsername,
        email,
        fullName,
        avatarUrl,
        roleId: customerRole.id,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, fullName, avatarUrl, updatedAt: new Date() },
      })
      .returning();

    if (!created) return null;
    const u = await getUserWithRoleById(created.id);
    return u && u.isActive ? u : null;
  } catch {
    return null;
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  }
  const token = authHeader.slice(7).trim();
  const user = await resolveUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc tài khoản đã bị khóa.' });
  }
  req.authUser = user;
  next();
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = await resolveUserFromToken(token);
    if (user) {
      req.authUser = user;
    }
  }
  next();
};

export const requireRoles = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    }
    if (!allowedRoles.includes(req.authUser.roleCode)) {
      return res.status(403).json({
        error: `Bạn không có quyền thực hiện chức năng này (yêu cầu quyền: ${allowedRoles.join(', ')}).`,
      });
    }
    next();
  };
};
