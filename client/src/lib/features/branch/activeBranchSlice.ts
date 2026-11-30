import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

const STORAGE_ID_KEY = "visitmi_active_branch_id";
const STORAGE_NAME_KEY = "visitmi_active_branch_name";

interface ActiveBranchState {
  selectedBranchId: string | null;
  selectedBranchName: string;
}

const getInitialBranchId = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_ID_KEY) || null;
  } catch {
    return null;
  }
};

const getInitialBranchName = (): string => {
  try {
    return localStorage.getItem(STORAGE_NAME_KEY) || "All Locations";
  } catch {
    return "All Locations";
  }
};

const initialState: ActiveBranchState = {
  selectedBranchId: getInitialBranchId(),
  selectedBranchName: getInitialBranchName(),
};

const activeBranchSlice = createSlice({
  name: "activeBranch",
  initialState,
  reducers: {
    setActiveBranch: (
      state,
      action: PayloadAction<{ id: string | null; name: string }>
    ) => {
      state.selectedBranchId = action.payload.id;
      state.selectedBranchName = action.payload.name;
      try {
        if (action.payload.id) {
          localStorage.setItem(STORAGE_ID_KEY, action.payload.id);
          localStorage.setItem(STORAGE_NAME_KEY, action.payload.name);
        } else {
          localStorage.removeItem(STORAGE_ID_KEY);
          localStorage.removeItem(STORAGE_NAME_KEY);
        }
      } catch {
        // Ignore storage errors in restricted environments
      }
    },
    resetActiveBranch: (state) => {
      state.selectedBranchId = null;
      state.selectedBranchName = "All Locations";
      try {
        localStorage.removeItem(STORAGE_ID_KEY);
        localStorage.removeItem(STORAGE_NAME_KEY);
      } catch {
        // Ignore storage errors
      }
    },
  },
  selectors: {
    selectSelectedBranchId: (state) => state.selectedBranchId,
    selectSelectedBranchName: (state) => state.selectedBranchName,
  },
});

export const { selectSelectedBranchId, selectSelectedBranchName } =
  activeBranchSlice.selectors;

export const { setActiveBranch, resetActiveBranch } = activeBranchSlice.actions;

export default activeBranchSlice.reducer;
