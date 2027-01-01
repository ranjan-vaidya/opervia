/**
 * Reads a required environment variable or throws a descriptive error.
 * @param {string} name
 * @returns {string}
 */
export function requireEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

export function getMongoUri() {
  return requireEnv("MONGODB_URI");
}

export function getMongoDbName() {
  return process.env.MONGODB_DB_NAME?.trim() || "opervia";
}

export function getOpenRouterConfig() {
  return {
    apiKey: process.env.OPENROUTER_API_KEY?.trim() || "",
    model:
      process.env.OPENROUTER_MODEL?.trim() ||
      "meta-llama/llama-3.3-70b-instruct:free",
    siteUrl: process.env.OPENROUTER_SITE_URL?.trim() || "http://localhost:3000",
    appName: process.env.OPENROUTER_APP_NAME?.trim() || "Opervia",
  };
}
