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

export const fetchSummaryById = createAsyncThunk('summary/fetchById', async ({ summaryId, guestToken }, { rejectWithValue }) => {
  try {
    const config = guestToken ? { headers: { 'X-Report-Token': guestToken } } : undefined;
    const { data } = await axiosInstance.get(`/summary/${summaryId}`, config);
    return { ...data, guestToken: guestToken ?? null };
  } catch (err) {
    return rejectWithValue({
      message: err.response?.data?.error || 'Failed to load summary',
      code: err.response?.data?.code || null,
      status: err.response?.status || null,
    });
  }
});

export const fetchSummaryTranslation = createAsyncThunk('summary/translate', async ({ summaryId, language, guestToken }, { rejectWithValue }) => {
  try {
    const config = guestToken ? { headers: { 'X-Report-Token': guestToken } } : undefined;
    const { data } = await axiosInstance.post(`/summary/${summaryId}/translate`, { language }, config);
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

export const LAST_SUMMARY_KEY = 'pf_last_summary_id';
export const REPORT_TOKEN_PREFIX = 'pf_report_token:';

function clearStoredReport(summaryId) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LAST_SUMMARY_KEY);
    if (summaryId && typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(REPORT_TOKEN_PREFIX + summaryId);
    }
  } catch {
    // Storage may be unavailable; in-memory state is still cleared.
  }
}

function clearSummaryState(state) {
  state.data = null;
  state.loading = false;
  state.error = null;
  state.errorCode = null;
  state.requestedNodeIds = null;
  state.reportPath = [];
  state.requestId = null;
  state.language = 'en';
  state.translation = emptyTranslation();
  state.guestToken = null;
  state.deleting = false;
  state.deleteError = null;
  state.deleteErrorCode = null;
}

export const deleteSummary = createAsyncThunk(
  'summary/delete',
  async ({ summaryId, guestToken }, { rejectWithValue }) => {
    try {
      const config = guestToken ? { headers: { 'X-Report-Token': guestToken } } : undefined;
      await axiosInstance.delete(`/summary/${summaryId}`, config);
      clearStoredReport(summaryId);
      return { summaryId };
    } catch (err) {
      return rejectWithValue({
        message: err.response?.data?.error || 'Failed to delete report',
        code: err.response?.data?.code || null,
        status: err.response?.status || null,
      });
    }
  },
);

function applyStoredReport(state, payload) {
  state.loading = false;
  state.error = null;
  state.errorCode = null;
  state.data = payload;
  state.guestToken = payload.guestToken ?? null;
  state.reportPath = payload.path ?? [];
  state.requestedNodeIds = (payload.path ?? []).map(node => String(node._id));
  state.language = 'en';
  state.translation = emptyTranslation();
  const cached = (payload.translations ?? []).find(item =>
    item.language === 'hi' && item.contentVersion === payload.contentVersion);
  if (cached) {
    state.translation = {
      ...emptyTranslation(),
      summaryId: payload.summaryId,
      language: 'hi',
      data: { ...cached, summaryId: payload.summaryId },
    };
  }
}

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
    guestToken: null,
    deleting: false,
    deleteError: null,
    deleteErrorCode: null,
  },
  reducers: {
    setReportLanguage: (state, action) => {
      if (action.payload === 'en' || action.payload === 'hi') state.language = action.payload;
    },
    clearSummary: (state) => {
      clearSummaryState(state);
    },
    clearSummaryDeleteError: (state) => {
      state.deleteError = null;
      state.deleteErrorCode = null;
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
        state.guestToken = null;
        if (!samePath || path.length) {
          state.reportPath = path.map(({ _id, label, category }) => ({ _id, label, category }));
        }
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchSummary.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.data = action.payload;
        state.guestToken = action.payload.guestToken ?? null;
      })
      .addCase(fetchSummary.rejected, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.error = action.payload?.message || 'Failed to generate summary';
        state.errorCode = action.payload?.code || null;
      })
      .addCase(fetchSummaryById.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.errorCode = null;
        state.data = null;
        state.guestToken = null;
        state.requestId = action.meta.requestId;
        state.language = 'en';
        state.translation = emptyTranslation();
      })
      .addCase(fetchSummaryById.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        applyStoredReport(state, action.payload);
      })
      .addCase(fetchSummaryById.rejected, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.loading = false;
        state.error = action.payload?.message || 'Failed to load summary';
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
      })
      .addCase(deleteSummary.pending, (state) => {
        state.deleting = true;
        state.deleteError = null;
        state.deleteErrorCode = null;
      })
      .addCase(deleteSummary.fulfilled, (state) => {
        clearSummaryState(state);
      })
      .addCase(deleteSummary.rejected, (state, action) => {
        state.deleting = false;
        state.deleteError = action.payload?.message || 'Failed to delete report';
        state.deleteErrorCode = action.payload?.code || null;
      });
  },
});

export const { clearSummary, clearSummaryDeleteError, setReportLanguage } = summarySlice.actions;
export default summarySlice.reducer;
