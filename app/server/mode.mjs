// Production or development, decided once for every module.
// Production when NODE_ENV=production, and also when a hosted database is set (DATABASE_URL)
// unless NODE_ENV=development says otherwise: a hosted server that forgot NODE_ENV must not run
// with development sign-in codes and open CORS.
import './env.mjs';

export const PROD = process.env.NODE_ENV === 'production' || (!!process.env.DATABASE_URL && process.env.NODE_ENV !== 'development');

const PRIVATE_IP = /^(::1|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\.|f[cd][0-9a-f]{2}:)/i;
/** This computer or the local network (for development-only conveniences). */
export const isPrivateIp = (ip) => PRIVATE_IP.test(String(ip ?? ''));
