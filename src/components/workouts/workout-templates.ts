/** Starting points for a workout card. Staff pick one, then edit the exercises for the member. */
export type WorkoutTemplate = {
  id: string;
  label: string;
  title: string;
  /** Card length in days. */
  durationDays: 1 | 7 | 14;
  content: string;
};

export const WORKOUT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: "one-day",
    label: "1 day workout card",
    title: "Full body day",
    durationDays: 1,
    content: `Full body
Warm up 5 min (treadmill or skipping)
Squat 3 x 12
Bench press 3 x 10
Seated row 3 x 12
Shoulder press 3 x 10
Plank 3 x 30 sec
Stretch 5 min`,
  },
  {
    id: "one-week",
    label: "1 week workout card",
    title: "Week plan",
    durationDays: 7,
    content: `Mon: Chest and triceps
Bench press 4 x 10
Incline dumbbell press 3 x 12
Triceps pushdown 3 x 12

Tue: Back and biceps
Lat pulldown 4 x 10
Seated row 3 x 12
Dumbbell curl 3 x 12

Wed: Legs
Squat 4 x 10
Leg press 3 x 12
Leg curl 3 x 12

Thu: Shoulders and abs
Shoulder press 4 x 10
Lateral raise 3 x 15
Plank 3 x 30 sec

Fri: Full body
Deadlift 3 x 8
Push ups 3 x 15
Lunges 3 x 12

Sat: Cardio 30 min
Sun: Rest`,
  },
  {
    id: "two-week",
    label: "2 week workout card",
    title: "2 week plan",
    durationDays: 14,
    content: `WEEK 1

Mon: Chest and triceps
Bench press 4 x 10
Triceps pushdown 3 x 12

Tue: Back and biceps
Lat pulldown 4 x 10
Dumbbell curl 3 x 12

Wed: Legs
Squat 4 x 10
Leg press 3 x 12

Thu: Shoulders and abs
Shoulder press 4 x 10
Plank 3 x 30 sec

Fri: Full body
Deadlift 3 x 8
Lunges 3 x 12

Sat: Cardio 30 min
Sun: Rest

WEEK 2

Mon: Chest and shoulders
Incline press 4 x 10
Lateral raise 3 x 15

Tue: Back and triceps
Seated row 4 x 10
Triceps dips 3 x 10

Wed: Legs and abs
Leg extension 3 x 12
Hanging knee raise 3 x 12

Thu: Arms
Barbell curl 3 x 10
Skull crusher 3 x 10

Fri: Full body circuit
4 rounds: squat, push ups, row, plank

Sat: Cardio 30 min
Sun: Rest`,
  },
];
