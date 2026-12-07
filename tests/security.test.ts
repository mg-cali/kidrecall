import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, securityHeaders } from "@/lib/security-headers";
import { requireSecret } from "@/lib/secrets";
import { readFileSync } from "node:fs";

describe("security headers", () => {
  const csp = buildContentSecurityPolicy("abc123", { dev: false });
  const headers = Object.fromEntries(securityHeaders(csp).map((header) => [header.key, header.value]));

  it("sends a strict content security policy", () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("'nonce-abc123'");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/google|facebook|doubleclick|plausible/i);
  });

  it("sends HSTS, nosniff, referrer policy, and frame denial", () => {
    expect(headers["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(headers["Strict-Transport-Security"]).toContain("includeSubDomains");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Content-Security-Policy"]).toBe(csp);
  });
});

describe("secrets", () => {
  it("refuses to run when a required secret is missing", () => {
    delete process.env.KIDRECALL_TEST_SECRET;
    expect(() => requireSecret("KIDRECALL_TEST_SECRET")).toThrow(/Missing secret/);
  });
});

describe("versions and repo hygiene", () => {
  it("keeps Next.js at 16.5.0 or newer and sharp at 0.35.5 or newer", () => {
    expect(() => execFileSync("node", ["scripts/check-versions.mjs"], { stdio: "pipe" })).not.toThrow();
  });

  it("does not commit an env file other than the example", () => {
    const gitignore = readFileSync(".gitignore", "utf8");
    expect(gitignore).toMatch(/\.env\*/);
    expect(gitignore).toMatch(/!\.env\.example/);
    expect(gitignore).toMatch(/\.claude\//);
    expect(gitignore).toMatch(/\.cursor\//);
    expect(gitignore).toMatch(/\.vscode\//);
    const example = readFileSync(".env.example", "utf8");
    expect(example).not.toMatch(/sk_live_|service_role|AKIA[0-9A-Z]{16}/);
  });
});
