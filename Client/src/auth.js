// Cognito / Amplify setup.
// Imported once in main.jsx BEFORE App so Amplify is configured
// before the Authenticator component renders.
//
// Values come from .env.local (never hard-code them, never commit them):
//   VITE_API_URL             -> base URL of the deployed API Gateway
//   VITE_USER_POOL_ID        -> Cognito user pool id
//   VITE_USER_POOL_CLIENT_ID -> Cognito app client id

import { Amplify } from 'aws-amplify';
import { fetchAuthSession } from 'aws-amplify/auth';

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const USER_POOL_ID = import.meta.env.VITE_USER_POOL_ID || '';
const USER_POOL_CLIENT_ID = import.meta.env.VITE_USER_POOL_CLIENT_ID || '';

// Fake-data mode needs no Cognito at all.
export const USE_FAKE = import.meta.env.VITE_USE_FAKE === 'true';

export const isConfigured = Boolean(API_URL && USER_POOL_ID && USER_POOL_CLIENT_ID);

if (!USE_FAKE) {
  if (isConfigured) {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: USER_POOL_ID,
          userPoolClientId: USER_POOL_CLIENT_ID,
        },
      },
    });
  } else {
    // eslint-disable-next-line no-console
    console.error(
      'Missing VITE_API_URL / VITE_USER_POOL_ID / VITE_USER_POOL_CLIENT_ID in .env.local',
    );
  }
}

// Returns the Cognito ID token. We send the ID token (not the access token)
// because API Gateway is configured to validate ID tokens from this user pool.
export async function getIdToken() {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  if (!token) {
    throw new Error('You are signed out. Please sign in again.');
  }
  return token;
}

// Reads the signed-in user's info straight from the ID token payload.
// The JWT "sub" claim is the userId the backend trusts (privacy rule 1).
export async function getSessionUser() {
  const session = await fetchAuthSession();
  const payload = session.tokens?.idToken?.payload;
  if (!payload?.sub) {
    throw new Error('You are signed out. Please sign in again.');
  }
  const email = payload.email ? String(payload.email) : '';
  // The pool only stores email, so "name" falls back to the email address.
  const name = payload.given_name
    ? String(payload.given_name)
    : payload.name
      ? String(payload.name).trim().split(/\s+/)[0]
      : email.split('@')[0];
  return { userId: String(payload.sub), name, email };
}

export { API_URL };
