/**
 * The Salary table links to User through two relations, so Prisma names them
 * User_Salary_employeeIdToUser and User_Salary_paidByIdToUser. The Finances page
 * reads `employee` and `paidBy`, so every salary response goes through this mapper.
 */
type SalaryRow = {
  User_Salary_employeeIdToUser?: unknown;
  User_Salary_paidByIdToUser?: unknown;
} & Record<string, unknown>;

export function toSalaryDto<T extends SalaryRow>(row: T) {
  const {
    User_Salary_employeeIdToUser: employee,
    User_Salary_paidByIdToUser: paidBy,
    ...rest
  } = row;
  return { ...rest, employee: employee ?? null, paidBy: paidBy ?? null };
}
