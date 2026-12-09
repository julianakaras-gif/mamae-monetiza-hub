import { describe, expect, it } from "vitest";
import { isPasswordLinkLanding } from "@/lib/authLinks";

describe("password link landing", () => {
  it("sends a recovery session to the create password screen", () => {
    expect(isPasswordLinkLanding("", "#access_token=abc&type=recovery")).toBe(true);
    expect(isPasswordLinkLanding("?code=abc", "")).toBe(true);
  });
  it("sends an expired link to the create password screen", () => {
    expect(isPasswordLinkLanding("", "#error=access_denied&error_code=otp_expired")).toBe(true);
  });
  it("keeps a plain visit going to login", () => {
    expect(isPasswordLinkLanding("", "")).toBe(false);
    expect(isPasswordLinkLanding("?utm_source=instagram", "")).toBe(false);
  });
});
