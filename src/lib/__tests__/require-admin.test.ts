import type { Session } from "next-auth";

jest.mock("@/lib/api-handler", () => ({
  ApiErrors: {
    unauthorized: () => ({ status: 401 }),
    forbidden: (msg: string) => ({ status: 403, msg }),
  },
}));

import { adminDenied } from "@/lib/require-admin";

const sessionWith = (role: string): Session =>
  ({ user: { id: "u1", role }, expires: "2099-01-01" }) as unknown as Session;

describe("adminDenied", () => {
  it("returns 401 when there is no session", () => {
    expect(adminDenied(null)).toEqual({ status: 401 });
  });

  it("returns 403 for SUB_ADMIN staff", () => {
    expect(adminDenied(sessionWith("SUB_ADMIN"))).toEqual({ status: 403, msg: "Admin required" });
  });

  it("returns null for ADMIN", () => {
    expect(adminDenied(sessionWith("ADMIN"))).toBeNull();
  });
});
