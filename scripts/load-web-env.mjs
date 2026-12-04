import nextEnv from '@next/env';
import { fileURLToPath } from 'node:url';
import { portConfig } from './port-config.mjs';

export const webRoot = fileURLToPath(new URL('../', import.meta.url));
export function loadWebEnv(dev = false) {
  process.env.NODE_ENV ||= dev ? 'development' : 'production';
  nextEnv.loadEnvConfig(webRoot, dev);
  const config = portConfig();
  process.env.PORT = config.port;
  process.env.APP_ORIGIN = config.appOrigin;
  return config;
}
