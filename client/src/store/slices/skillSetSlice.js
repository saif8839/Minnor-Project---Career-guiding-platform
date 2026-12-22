import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const MAX_SELECTED_SKILLS = 8;

const emptyResult = () => ({
  data: null,
  loading: false,
  error: null,
  code: null,
  requestId: null,
});

export const findStoredMatches = createAsyncThunk('skillSet/findStoredMatches', async (skillIds, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/skills/matches', { skillIds });
    return data;
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'Stored career matches are unavailable right now.',
      code: err.response?.data?.code || null,
    });
  }
}, {
  condition: (skillIds, { getState }) => {
    const { stored } = getState().skillSet;
    return skillIds.length > 0 && skillIds.length <= MAX_SELECTED_SKILLS && !stored.loading;
  },
});

export const discoverSkillCareers = createAsyncThunk('skillSet/discoverSkillCareers', async (skillIds, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/skills/discover', { skillIds });
    return data;
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'AI career discovery is unavailable right now.',
      code: err.response?.data?.code || null,
    });
  }
}, {
  condition: (skillIds, { getState }) => {
    const { ai } = getState().skillSet;
    return skillIds.length > 0 && skillIds.length <= MAX_SELECTED_SKILLS && !ai.loading;
  },
});

function resetResults(state) {
  state.stored = emptyResult();
  state.ai = emptyResult();
}

const skillSetSlice = createSlice({
  name: 'skillSet',
  initialState: {
    selected: [],
    stored: emptyResult(),
    ai: emptyResult(),
  },
  reducers: {
    toggleSkill: (state, action) => {
      const node = action.payload;
      if (!node?._id || node.category !== 'skill') return;
      const id = String(node._id);
      const index = state.selected.findIndex(skill => skill._id === id);
      if (index === -1) {
        if (state.selected.length >= MAX_SELECTED_SKILLS) return;
        state.selected.push({ _id: id, label: node.label, category: 'skill' });
      } else {
        state.selected.splice(index, 1);
      }
      resetResults(state);
    },
    removeSkill: (state, action) => {
      state.selected = state.selected.filter(skill => skill._id !== String(action.payload));
      resetResults(state);
    },
    clearSkills: (state) => {
      state.selected = [];
      resetResults(state);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(findStoredMatches.pending, (state, action) => {
        state.stored = { ...emptyResult(), loading: true, requestId: action.meta.requestId };
      })
      .addCase(findStoredMatches.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.stored.requestId) return;
        state.stored = { ...emptyResult(), data: action.payload };
      })
      .addCase(findStoredMatches.rejected, (state, action) => {
        if (action.meta.requestId !== state.stored.requestId) return;
        state.stored = {
          ...emptyResult(),
          error: action.payload?.message || 'Stored career matches are unavailable right now.',
          code: action.payload?.code || null,
        };
      })
      .addCase(discoverSkillCareers.pending, (state, action) => {
        state.ai = { ...emptyResult(), loading: true, requestId: action.meta.requestId };
      })
      .addCase(discoverSkillCareers.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.ai.requestId) return;
        state.ai = { ...emptyResult(), data: action.payload };
      })
      .addCase(discoverSkillCareers.rejected, (state, action) => {
        if (action.meta.requestId !== state.ai.requestId) return;
        state.ai = {
          ...emptyResult(),
          error: action.payload?.message || 'AI career discovery is unavailable right now.',
          code: action.payload?.code || null,
        };
      });
  },
});

export const { toggleSkill, removeSkill, clearSkills } = skillSetSlice.actions;
export default skillSetSlice.reducer;
