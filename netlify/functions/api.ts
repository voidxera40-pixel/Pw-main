import serverless from 'serverless-http';
import { createApiApp } from '../../server/createApiApp';

const app = createApiApp();
const baseHandler = serverless(app, {
  binary: [
    'application/pdf',
    'application/octet-stream',
    'video/*',
    'audio/*',
    'image/*',
  ],
});

interface NetlifyEvent {
  path?: string;
  rawUrl?: string;
  [key: string]: unknown;
}

export const handler = async (event: NetlifyEvent, context: Record<string, unknown> = {}) => {
  const rawPath = typeof event.path === 'string' ? event.path : '';
  if (rawPath.startsWith('/.netlify/functions/api')) {
    const suffix = rawPath.slice('/.netlify/functions/api'.length);
    event.path = `/api${suffix.startsWith('/') ? suffix : `/${suffix}`}`;
  } else if (rawPath && !rawPath.startsWith('/api')) {
    event.path = `/api${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}`;
  }
  return baseHandler(event, context);
};
