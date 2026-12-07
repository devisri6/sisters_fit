export type Sex = 'F' | 'M'
export type GoalType = 'Weight loss' | 'Maintain' | 'Weight gain'
export type LogType = 'Meal' | 'Water' | 'Exercise'

export interface Group {
  id: string
  name: string
  invite_code: string
  start_date: string
  end_date: string
  created_by: string | null
}

export interface Profile {
  id: string
  email: string | null
  name: string | null
  group_id: string | null
  age: number | null
  sex: Sex | null
  height_cm: number | null
  goal_type: GoalType
  target_weight: number | null
  weekly_goal: number | null
  activity_factor: number
  water_goal: number
  starting_weight: number | null
  avatar_color: string | null
}

export interface LogEntry {
  id: string
  user_id: string
  date: string
  log_type: LogType
  meal_activity: string | null
  details: string | null
  quantity: number | null
  calories: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  total_sugar: number | null
  added_sugar: number | null
  water_l: number | null
  duration_min: number | null
  burn_kcal: number | null
  confirmed: boolean
  notes: string | null
  created_at: string
}

export const MEASUREMENTS = ['neck', 'chest', 'waist', 'abdomen', 'hips', 'arm', 'thigh', 'calf'] as const
export type Measurement = (typeof MEASUREMENTS)[number]
export type Metric = 'weight' | Measurement

export type WeeklyCheckin = {
  id: string
  user_id: string
  week_start: string
  completed: boolean
  notes: string | null
} & Record<Metric, number | null>

export interface HabitLog {
  id: string
  user_id: string
  date: string
  meals: boolean
  hydration: boolean
  workout: boolean
  no_sugar: boolean
  checkin: boolean
}

export interface ProfileSnapshot {
  id: string
  user_id: string
  week_start: string
  age: number | null
  sex: string | null
  height_cm: number | null
  current_weight: number | null
  goal_type: string | null
  target_weight: number | null
  weekly_goal: number | null
  activity_factor: number | null
  bmr: number | null
  tdee: number | null
  calorie_target: number | null
  protein_target: number | null
  water_goal: number | null
  notes: string | null
}
