export const DASHBOARD_REFRESH_EVENT = "ironmacro:dashboard-refresh";

export interface DashboardMealDelta {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Today had no meal logs before this write. */
  addsDay?: boolean;
  /** This write removed today's last meal log. */
  removesDay?: boolean;
}

export interface DashboardSetDelta {
  weightKg: number;
  reps: number;
  exerciseId: number;
  exerciseName: string;
}

export interface DashboardRefreshDetail {
  meal?: DashboardMealDelta;
  set?: DashboardSetDelta;
}

export function notifyDashboardRefresh(detail?: DashboardRefreshDetail) {
  window.dispatchEvent(new CustomEvent<DashboardRefreshDetail>(DASHBOARD_REFRESH_EVENT, { detail }));
}
