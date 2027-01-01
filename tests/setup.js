import { vi } from "vitest";

// Prevent next-auth v5 ESM extensionless `next/server` imports during Vitest runs
// of backend services and pure helper modules.
vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));
