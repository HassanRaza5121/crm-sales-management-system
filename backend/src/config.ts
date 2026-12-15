export function readConfig(env = process.env): {
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: number;
  port: number;
  frontendOrigin: string;
} {
  const databaseUrl = env.DATABASE_URL;
  const jwtSecret = env.JWT_SECRET;
  const jwtExpiresIn = Number(env.JWT_EXPIRES_IN || 3600);
  const port = Number(env.PORT || 3001);
  const frontendOrigin = env.FRONTEND_ORIGIN || "http://localhost:3000";
  if (!databaseUrl || !/^postgres(?:ql)?:\/\//.test(databaseUrl)) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL");
  }
  if (!jwtSecret || Buffer.byteLength(jwtSecret) < 32) {
    throw new Error("JWT_SECRET must contain at least 32 bytes");
  }
  if (
    !Number.isSafeInteger(jwtExpiresIn) ||
    jwtExpiresIn < 1 ||
    jwtExpiresIn > 86400
  ) {
    throw new Error("JWT_EXPIRES_IN must be between 1 and 86400 seconds");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be between 1 and 65535");
  }
  if (
    !/^https?:$/.test(new URL(frontendOrigin).protocol) ||
    new URL(frontendOrigin).origin !== frontendOrigin
  ) {
    throw new Error("FRONTEND_ORIGIN must be an HTTP origin");
  }
  return { databaseUrl, jwtSecret, jwtExpiresIn, port, frontendOrigin };
}
