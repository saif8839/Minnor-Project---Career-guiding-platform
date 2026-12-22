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

export const fetchSummaryTranslation = createAsyncThunk('summary/translate', async ({ summaryId, language }, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post(`/summary/${summaryId}/translate`, { language });
    return data;
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'Hindi translation is unavailable right now.',
      code: err.response?.data?.code || null,
      status: err.response?.status || null,
    });
  }
});

const emptyTranslation = () => ({
  summaryId: null,
  language: null,
  data: null,
  loading: false,
  error: null,
  code: null,
  requestId: null,
});

const summarySlice = createSlice({
  name: 'summary',
  initialState: {
    data: null,
    loading: false,
    error: null,
    errorCode: null,
    requestedNodeIds: null,
    reportPath: [],
    requestId: null,
    language: 'en',
    translation: emptyTranslation(),
  },
  reducers: {
    setReportLanguage: (state, action) => {
      if (action.payload === 'en' || action.payload === 'hi') state.language = action.payload;
    },
    clearSummary: (state) => {
      state.data = null;
      state.error = null;
      state.errorCode = null;
      state.requestedNodeIds = null;
      state.reportPath = [];
      state.requestId = null;
      state.loading = false;
      state.language = 'en';
      state.translation = emptyTranslation();
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSummary.pending, (state, action) => {
        const { nodeIds, path = [] } = action.meta.arg;
        const samePath = state.requestedNodeIds?.length === nodeIds.length &&
          nodeIds.every((id, i) => id === state.requestedNodeIds[i]);
        state.loading = true;
        // A retry must not take a usable fallback report away from the reader.
        if (!samePath || !state.data?.fallback) state.data = null;
        state.error = null;
        state.errorCode = null;
        state.requestedNodeIds = nodeIds;
        state.language = 'en';
        state.translation = emptyTranslation();
        if (!samePath || path.length) {
          state.reportPath = path.map(({ _id, label, category }) => ({ _id, label, category }));
        }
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
      })
      .addCase(fetchSummaryTranslation.pending, (state, action) => {
        const { summaryId, language } = action.meta.arg;
        state.translation = {
          ...emptyTranslation(),
          summaryId,
          language,
          loading: true,
          requestId: action.meta.requestId,
        };
      })
      .addCase(fetchSummaryTranslation.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.translation.requestId) return;
        state.translation = {
          ...emptyTranslation(),
          summaryId: action.payload.summaryId,
          language: action.payload.language,
          data: action.payload,
        };
      })
      .addCase(fetchSummaryTranslation.rejected, (state, action) => {
        if (action.meta.requestId !== state.translation.requestId) return;
        state.translation.loading = false;
        state.translation.error = action.payload?.message || 'Hindi translation is unavailable right now.';
        state.translation.code = action.payload?.code || null;
      });
  },
});

export const { clearSummary, setReportLanguage } = summarySlice.actions;
export default summarySlice.reducer;
