import { configureStore } from "@reduxjs/toolkit";
import portalReducer, { buildInitialState } from "./portalSlice";
import type { PersistedPortalData, PortalState } from "./types";

export const STORAGE_KEY = "alumni_portal_redux_v2";

function extractPersistedData(state: PortalState): PersistedPortalData {
  return {
    session: state.session,
    registeredUsers: state.registeredUsers,
    alumniStats: state.alumniStats,
    studentStats: state.studentStats,
    adminStats: state.adminStats,
    directory: state.directory,
    messages: state.messages,
    jobs: state.jobs,
    resume: state.resume,
    mentors: state.mentors,
    pendingApprovals: state.pendingApprovals,
    notices: state.notices,
  };
}

function loadPersistedData(): Partial<PersistedPortalData> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedPortalData>;
  } catch {
    return null;
  }
}

function savePersistedData(state: PortalState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(extractPersistedData(state)));
  } catch {
    // Ignore storage write errors in restricted browsing contexts
  }
}

export const store = configureStore({
  reducer: {
    portal: portalReducer,
  },
  preloadedState: {
    portal: buildInitialState(loadPersistedData()),
  },
});

let previousPortal = store.getState().portal;
store.subscribe(() => {
  const currentPortal = store.getState().portal;
  if (currentPortal !== previousPortal) {
    previousPortal = currentPortal;
    savePersistedData(currentPortal);
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
