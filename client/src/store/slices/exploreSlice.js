import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const STARTING_CATEGORIES = [
  { id: 'education', label: 'Education' },
  { id: 'degrees', label: 'Degrees' },
  { id: 'subjects', label: 'Subjects' },
  { id: 'skills', label: 'Skills' },
  { id: 'careers', label: 'Careers' },
  { id: 'interests', label: 'Explore interests' },
];

export const STARTING_LIMIT = 6;

export const fetchStartingPoints = createAsyncThunk('explore/fetchStartingPoints', async (
  { category, interest, page = 1, append = false },
  { rejectWithValue },
) => {
  try {
    const params = new URLSearchParams({ page: String(page), limit: String(STARTING_LIMIT) });
    if (interest) params.set('interest', interest);
    else params.set('category', category);
    const { data } = await axiosInstance.get(`/explore?${params.toString()}`);
    return { ...data, append };
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'Starting points are unavailable right now.',
      code: err.response?.data?.code || null,
    });
  }
});

export const fetchInterests = createAsyncThunk('explore/fetchInterests', async (_, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.get('/explore/interests');
    return data;
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'Interest areas are unavailable right now.',
      code: err.response?.data?.code || null,
    });
  }
});

const emptyResults = () => ({
  items: [],
  page: 1,
  total: 0,
  hasMore: false,
  loading: false,
  error: null,
  code: null,
  requestId: null,
});

const initialState = () => ({
  category: 'education',
  interest: null,
  ...emptyResults(),
  interests: [],
  interestsLoading: false,
  interestsError: null,
  aiQuery: null,
});

const exploreSlice = createSlice({
  name: 'explore',
  initialState: initialState(),
  reducers: {
    selectCategory: (state, action) => {
      state.category = action.payload;
      state.interest = null;
      Object.assign(state, emptyResults());
      state.aiQuery = null;
    },
    selectInterest: (state, action) => {
      state.category = 'interests';
      state.interest = action.payload;
      Object.assign(state, emptyResults());
      state.aiQuery = null;
    },
    setAiQuery: (state, action) => {
      state.aiQuery = action.payload;
    },
    resetExplore: () => initialState(),
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchStartingPoints.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.code = null;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchStartingPoints.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        const { append, items, page, total, hasMore } = action.payload;
        const merged = append
          ? [...state.items, ...items.filter(item => !state.items.some(existing => String(existing._id) === String(item._id)))]
          : items;
        state.items = merged;
        state.page = page;
        state.total = total;
        state.hasMore = hasMore;
        state.loading = false;
        state.error = null;
        state.code = null;
      })
      .addCase(fetchStartingPoints.rejected, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.error = action.payload?.message || 'Starting points are unavailable right now.';
        state.code = action.payload?.code || null;
      })
      .addCase(fetchInterests.pending, (state) => {
        state.interestsLoading = true;
        state.interestsError = null;
      })
      .addCase(fetchInterests.fulfilled, (state, action) => {
        state.interestsLoading = false;
        state.interests = action.payload;
      })
      .addCase(fetchInterests.rejected, (state, action) => {
        state.interestsLoading = false;
        state.interestsError = action.payload?.message || 'Interest areas are unavailable right now.';
      });
  },
});

export const { selectCategory, selectInterest, setAiQuery, resetExplore } = exploreSlice.actions;
export default exploreSlice.reducer;
