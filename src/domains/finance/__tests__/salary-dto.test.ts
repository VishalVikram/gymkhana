import { toSalaryDto } from "../salary-dto";

describe("toSalaryDto", () => {
  it("renames the Prisma relation fields to employee and paidBy", () => {
    const dto = toSalaryDto({
      id: "s1",
      amount: 1000,
      User_Salary_employeeIdToUser: { id: "u1", name: "Asha", email: "a@x.in", role: "SUB_ADMIN" },
      User_Salary_paidByIdToUser: { id: "u2", name: "Vishal" },
    });
    expect(dto.employee).toEqual({ id: "u1", name: "Asha", email: "a@x.in", role: "SUB_ADMIN" });
    expect(dto.paidBy).toEqual({ id: "u2", name: "Vishal" });
    expect(dto).not.toHaveProperty("User_Salary_employeeIdToUser");
    expect(dto).not.toHaveProperty("User_Salary_paidByIdToUser");
    expect(dto.id).toBe("s1");
  });

  it("returns null instead of undefined when a relation is missing", () => {
    const dto = toSalaryDto({ id: "s2" });
    expect(dto.employee).toBeNull();
    expect(dto.paidBy).toBeNull();
  });
});
