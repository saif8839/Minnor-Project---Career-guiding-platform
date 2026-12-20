import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const fetchSummary = createAsyncThunk('summary/fetch', async ({ nodeIds }, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/summary', { nodeIds });
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.error || 'Failed to generate summary');
  }
});

const summarySlice = createSlice({
  name: 'summary',
  initialState: {
    data: null,
    loading: false,
    error: null,
  },
  reducers: {
    clearSummary: (state) => { state.data = null; state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSummary.pending, (state) => { state.loading = true; state.data = null; state.error = null; })
      .addCase(fetchSummary.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(fetchSummary.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearSummary } = summarySlice.actions;
export default summarySlice.reducer;
