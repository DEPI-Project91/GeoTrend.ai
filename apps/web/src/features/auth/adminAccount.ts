export interface AdminAccountConfig {
  email: string;
  salt: string;
  hash: string;
  iterations: number;
}

export const adminAccount = {
  email: "sdm50969@gmail.com",
  salt: "c3fd6f2f39780ea5d58a88e70dfc23ab",
  hash: "95dfdc642a3021c10d69d1572df74153bd32132ac11fbd51ad08b6dd23f0ee7d",
  iterations: 210000,
} as const;

export function isAdminConfigured(config: AdminAccountConfig = adminAccount): boolean {
  return Boolean(
    config.email.trim() &&
      config.salt &&
      config.hash &&
      Number.isFinite(config.iterations) &&
      config.iterations > 0,
  );
}