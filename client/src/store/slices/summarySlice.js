import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const fetchSummary = createAsyncThunk('summary/fetch', async ({ nodeIds }, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/summary', { nodeIds });
    return data;
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'Failed to generate summary',
      code: err.response?.data?.code || null,
      status: err.response?.status || null,
    });
  }
});

const summarySlice = createSlice({
  name: 'summary',
  initialState: {
    data: null,
    loading: false,
    error: null,
    errorCode: null,
    requestedNodeIds: null,
    requestId: null,
  },
  reducers: {
    clearSummary: (state) => {
      state.data = null;
      state.error = null;
      state.errorCode = null;
      state.requestedNodeIds = null;
      state.requestId = null;
      state.loading = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSummary.pending, (state, action) => {
        state.loading = true;
        state.data = null;
        state.error = null;
        state.errorCode = null;
        state.requestedNodeIds = action.meta.arg.nodeIds;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchSummary.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(fetchSummary.rejected, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.error = action.payload?.message || 'Failed to generate summary';
        state.errorCode = action.payload?.code || null;
      });
  },
});

export const { clearSummary } = summarySlice.actions;
export default summarySlice.reducer;
