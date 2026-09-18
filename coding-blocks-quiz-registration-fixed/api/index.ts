import app from '../backend/src/server.js';

export default function handler(req: any, res: any) {
  const rawPath = req.query?.path;
  const path = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath || '');
  const query = new URL(req.url || '/', 'http://localhost');
  query.searchParams.delete('path');
  const search = query.searchParams.toString();

  req.url = `/api/${path}${search ? `?${search}` : ''}`;
  return app(req, res);
}
