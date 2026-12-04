// Keep the default bind private. APP_ORIGIN may deliberately point at a proxy.
export function portConfig(env = process.env) {
  const raw = env.PORT === undefined ? '3000' : String(env.PORT).trim();
  if (!/^\d{1,5}$/.test(raw) || Number(raw) < 1 || Number(raw) > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535. Check your environment files.');
  }
  const port = String(Number(raw));
  const localOrigin = `http://127.0.0.1:${port}`;
  return {port, localOrigin, appOrigin: env.APP_ORIGIN || localOrigin};
}
