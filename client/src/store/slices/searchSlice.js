import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const searchNodes = createAsyncThunk('search/searchNodes', async ({ query, generate = false, supplement = false }, { rejectWithValue }) => {
  try {
    const { data } = generate
      ? await axiosInstance.post('/search/generate', { q: query, ...(supplement && { supplement: true }) })
      : await axiosInstance.get(`/search?q=${encodeURIComponent(query)}`);
    return { results: data, generate };
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'Search failed',
      code: err.response?.data?.code || null,
      status: err.response?.status || null,
    });
  }
});

const searchSlice = createSlice({
  name: 'search',
  initialState: {
    query: '',
    results: [],
    dropdownOpen: false,
    loading: false,
    generating: false,
    generated: false,
    error: null,
    errorCode: null,
    requestId: null,
  },
  reducers: {
    setQuery: (state, action) => {
      state.query = action.payload;
      state.requestId = null;
      state.results = [];
      state.dropdownOpen = false;
      state.loading = false;
      state.generating = false;
      state.generated = false;
      state.error = null;
      state.errorCode = null;
    },
    setDropdownOpen: (state, action) => { state.dropdownOpen = action.payload; },
    clearSearch: (state) => {
      state.query = '';
      state.results = [];
      state.dropdownOpen = false;
      state.loading = false;
      state.generating = false;
      state.generated = false;
      state.error = null;
      state.errorCode = null;
      state.requestId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(searchNodes.pending, (state, action) => {
        const { query, generate = false } = action.meta.arg;
        if (query !== state.query.trim()) return;
        state.requestId = action.meta.requestId;
        state.loading = true;
        state.generating = Boolean(generate);
        state.error = null;
        state.errorCode = null;
        state.dropdownOpen = true;
      })
      .addCase(searchNodes.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.generating = false;
        state.error = null;
        state.errorCode = null;
        state.results = action.payload.results;
        state.generated = Boolean(action.payload.generate && action.payload.results.length);
        state.dropdownOpen = state.query.trim().length >= 2;
      })
      .addCase(searchNodes.rejected, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.generating = false;
        state.error = action.payload?.message || 'Search failed';
        state.errorCode = action.payload?.code || null;
        // Keep stored matches visible when an explicit AI request fails.
        if (!action.meta.arg.generate) state.results = [];
        state.dropdownOpen = state.query.trim().length >= 2;
      });
  },
});

export const { setQuery, setDropdownOpen, clearSearch } = searchSlice.actions;
export default searchSlice.reducer;
