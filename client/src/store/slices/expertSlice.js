import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios.js';

export const fetchExperts = createAsyncThunk('experts/fetch', async (_, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.get('/experts');
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.error || 'Failed to load experts');
  }
});

export const uploadExpert = createAsyncThunk('experts/upload', async (expertData, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.post('/experts/upload', expertData);
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.error || 'Upload failed');
  }
});

const expertSlice = createSlice({
  name: 'experts',
  initialState: {
    experts: [],
    loading: false,
    error: null,
    uploading: false,
    uploadStatus: null,
    uploadError: null,
  },
  reducers: {
    clearUploadStatus: (state) => {
      state.uploadStatus = null;
      state.uploadError = null;
    },
    resetExperts: (state) => {
      state.experts = [];
      state.loading = false;
      state.error = null;
      state.uploading = false;
      state.uploadStatus = null;
      state.uploadError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchExperts.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchExperts.fulfilled, (state, action) => {
        state.loading = false;
        state.experts = action.payload;
      })
      .addCase(fetchExperts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(uploadExpert.pending, (state) => {
        state.uploading = true;
        state.uploadStatus = null;
        state.uploadError = null;
      })
      .addCase(uploadExpert.fulfilled, (state, action) => {
        state.uploading = false;
        state.uploadStatus = 'success';
        state.experts.unshift(action.payload);
      })
      .addCase(uploadExpert.rejected, (state, action) => {
        state.uploading = false;
        state.uploadStatus = 'error';
        state.uploadError = action.payload;
      });
  },
});

export const { clearUploadStatus, resetExperts } = expertSlice.actions;
export default expertSlice.reducer;
