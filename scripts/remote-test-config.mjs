const REQUIRED_ENV = [
  "ENT_TEST_SUPABASE_URL",
  "ENT_TEST_SUPABASE_ANON_KEY",
  "ENT_TEST_SUPABASE_PASSWORD",
];
const PRODUCTION_HOST = "aezjxrqdydrcldkbegsc.supabase.co";

export function remoteTestConfig() {
  if (process.env.ENT_ALLOW_REMOTE_TESTS !== "1") {
    throw new Error("Tests Supabase distants désactivés. Définis ENT_ALLOW_REMOTE_TESTS=1 explicitement pour les autoriser.");
  }

  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Configuration absente : ${missing.join(", ")}. Utilise uniquement un projet de test jetable.`);
  }

  let endpoint;
  try {
    endpoint = new URL(process.env.ENT_TEST_SUPABASE_URL);
  } catch {
    throw new Error("ENT_TEST_SUPABASE_URL doit être une URL valide.");
  }

  const localHost = ["localhost", "127.0.0.1", "::1"].includes(endpoint.hostname);
  if (endpoint.protocol !== "https:" && !(localHost && endpoint.protocol === "http:")) {
    throw new Error("Les tests acceptent HTTPS uniquement, sauf pour un Supabase local sur loopback.");
  }
  if (endpoint.hostname.toLowerCase() === PRODUCTION_HOST) {
    throw new Error("Ce projet Supabase est interdit pour les tests. Utilise un projet de test jetable.");
  }

  return {
    url: endpoint.origin,
    anonKey: process.env.ENT_TEST_SUPABASE_ANON_KEY,
    password: process.env.ENT_TEST_SUPABASE_PASSWORD,
  };
}