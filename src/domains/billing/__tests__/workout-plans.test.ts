import { ProgramType } from "@prisma/client";
import { WORKOUT_PLANS } from "../constants";

describe("WORKOUT_PLANS", () => {
  it("has a plan for every ProgramType, so bill creation never stores an undefined workoutPlan", () => {
    for (const program of Object.values(ProgramType)) {
      const plan = WORKOUT_PLANS[program as keyof typeof WORKOUT_PLANS];
      expect(plan).toBeDefined();
      expect(typeof JSON.stringify(plan)).toBe("string");
    }
  });
});
