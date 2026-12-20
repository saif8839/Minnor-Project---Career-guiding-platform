import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const searchNodes = createAsyncThunk('search/searchNodes', async (query, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.get(`/search?q=${encodeURIComponent(query)}`);
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.error || 'Search failed');
  }
});

const searchSlice = createSlice({
  name: 'search',
  initialState: {
    query: '',
    results: [],
    dropdownOpen: false,
    loading: false,
    error: null,
  },
  reducers: {
    setQuery: (state, action) => { state.query = action.payload; },
    setDropdownOpen: (state, action) => { state.dropdownOpen = action.payload; },
    clearSearch: (state) => {
      state.query = '';
      state.results = [];
      state.dropdownOpen = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(searchNodes.pending, (state) => { state.loading = true; state.error = null; state.dropdownOpen = true; })
      .addCase(searchNodes.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.results = action.payload;
        state.dropdownOpen = action.payload.length > 0;
      })
      .addCase(searchNodes.rejected, (state, action) => {
        state.loading = false;
        state.results = [];
        state.error = action.payload;
      });
  },
});

export const { setQuery, setDropdownOpen, clearSearch } = searchSlice.actions;
export default searchSlice.reducer;
