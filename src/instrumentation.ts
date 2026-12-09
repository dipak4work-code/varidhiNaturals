/** Runs once when the server starts. Refuses to serve a live deployment with an unsafe configuration. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { checkProductionEnv, isLiveDeployment } = await import('./server/env-check');
  if (!isLiveDeployment()) return;
  const { errors, warnings } = checkProductionEnv();
  for (const w of warnings) console.warn(`[env] ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`[env] ${e}`);
    throw new Error(`Production configuration is unsafe (${errors.length} problem(s)); see the [env] lines above.`);
  }
}
