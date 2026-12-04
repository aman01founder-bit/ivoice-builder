import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { findUserByUid, upsertGoogleUser } from '../db/repository.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  authProvider: 'google' | 'email' | 'guest';
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

interface SessionPayload {
  uid: string;
  email: string;
  displayName: string;
  authProvider: 'email' | 'guest';
  exp: number;
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp'>,
  ttlSeconds = 60 * 60 * 24 * 7
): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `be_v1.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'be_v1') return null;
    const [, encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!decoded.uid || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token is missing.' });
  }

  if (token.startsWith('be_v1.')) {
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(401).json({ error: 'Session expired or invalid.' });
    }
    try {
      const dbUser = await findUserByUid(session.uid);
      if (!dbUser) {
        return res.status(401).json({ error: 'Account not found.' });
      }
      req.user = {
        uid: dbUser.uid,
        email: dbUser.email,
        displayName: dbUser.displayName,
        authProvider: session.authProvider,
      };
      return next();
    } catch (error) {
      console.error('Auth session lookup failed:', error);
      return res.status(500).json({ error: 'Authentication check failed.' });
    }
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    const email = decodedToken.email || `${decodedToken.uid}@google.user`;
    const displayName =
      typeof decodedToken.name === 'string' ? decodedToken.name : '';
    await upsertGoogleUser(decodedToken.uid, email, displayName);
    req.user = {
      uid: decodedToken.uid,
      email,
      displayName,
      authProvider: 'google',
    };
    return next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    return res.status(401).json({ error: 'Invalid or expired sign-in token.' });
  }
}
