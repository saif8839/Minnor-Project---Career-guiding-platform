import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Send, ShieldCheck, Upload } from 'lucide-react';
import { clearUploadStatus, uploadExpert } from '../store/slices/expertSlice';
import Alert from './ui/Alert';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Card from './ui/Card';
import { Field, Input, Textarea } from './ui/Input';

const emptyForm = { name: '', field: '', bio: '', videoUrl: '' };

export default function MentorUploadForm({ onClose, onPublished }) {
  const dispatch = useDispatch();
  const { uploading, uploadStatus, uploadError } = useSelector((s) => s.experts);
  const [form, setForm] = useState(emptyForm);
  const [localError, setLocalError] = useState('');

  const serverError = uploadStatus === 'error' ? uploadError : '';
  const formError = localError || serverError;

  const updateField = (key) => (event) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [key]: value }));
    if (localError) setLocalError('');
    if (uploadStatus === 'error') dispatch(clearUploadStatus());
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (uploading) return;

    if (!form.name.trim() || !form.field.trim() || !form.videoUrl.trim()) {
      if (uploadStatus === 'error') dispatch(clearUploadStatus());
      setLocalError('Add your name, field and a YouTube link or video ID before publishing.');
      return;
    }

    setLocalError('');
    const result = await dispatch(
      uploadExpert({
        name: form.name.trim(),
        field: form.field.trim(),
        bio: form.bio.trim(),
        videoUrl: form.videoUrl.trim(),
      }),
    );
    if (uploadExpert.fulfilled.match(result)) {
      setForm(emptyForm);
      onPublished();
    }
  };

  const handleCancel = () => {
    dispatch(clearUploadStatus());
    onClose();
  };

  return (
    <Card
      id="mentor-upload-panel"
      className="upload-panel"
      aria-labelledby="upload-title"
    >
      <div className="upload-panel__head">
        <div>
          <p className="mentors-kicker">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Approved mentor tools
          </p>
          <h2 id="upload-title">Share a mentor video</h2>
          <p>
            Add a YouTube video and a short profile. Once published, it appears at the top of the
            directory.
          </p>
        </div>
        <Badge variant="success" size="sm" icon={ShieldCheck}>
          Approved mentor
        </Badge>
      </div>

      <form className="upload-form" onSubmit={handleSubmit} noValidate>
        <div className="upload-form__grid">
          <Field label="Your name" htmlFor="expert-name" required>
            <Input
              id="expert-name"
              name="name"
              type="text"
              value={form.name}
              onChange={updateField('name')}
              placeholder="Dr. Priya Sharma"
              autoComplete="name"
              maxLength={100}
              disabled={uploading}
              required
              aria-describedby="expert-name-hint"
            />
            <span className="sr-only" id="expert-name-hint">
              The name shown on the mentor profile.
            </span>
          </Field>

          <Field label="Field / specialisation" htmlFor="expert-field" required>
            <Input
              id="expert-field"
              name="field"
              type="text"
              value={form.field}
              onChange={updateField('field')}
              placeholder="Data Science & AI"
              maxLength={120}
              disabled={uploading}
              required
              aria-describedby="expert-field-hint"
            />
            <span className="sr-only" id="expert-field-hint">
              The subject area students can filter by.
            </span>
          </Field>

          <Field
            label="YouTube video link"
            htmlFor="expert-video"
            required
            hint="Paste a YouTube link (watch, youtu.be or Shorts) or an 11-character video ID."
            className="upload-form__full"
          >
            <Input
              id="expert-video"
              name="videoUrl"
              type="url"
              value={form.videoUrl}
              onChange={updateField('videoUrl')}
              placeholder="https://www.youtube.com/watch?v=..."
              inputMode="url"
              maxLength={2048}
              disabled={uploading}
              required
              aria-describedby="expert-video-hint"
            />
          </Field>

          <Field
            label="Short bio"
            htmlFor="expert-bio"
            hint="Optional. Share the path you have taken and how you can help students."
            className="upload-form__full"
          >
            <Textarea
              id="expert-bio"
              name="bio"
              rows={3}
              value={form.bio}
              onChange={updateField('bio')}
              placeholder="A short introduction students will see on your profile card."
              maxLength={2000}
              disabled={uploading}
              aria-describedby="expert-bio-hint"
            />
          </Field>
        </div>

        {formError && (
          <Alert variant="danger" title="We couldn't publish your video" className="upload-form__alert">
            {formError}
          </Alert>
        )}

        <div className="upload-form__actions">
          <Button
            type="button"
            variant="ghost"
            onClick={handleCancel}
            disabled={uploading}
            id="upload-cancel-btn"
          >
            Cancel
          </Button>
          <Button type="submit" loading={uploading} id="upload-submit-btn">
            {!uploading && <Send className="h-4 w-4" aria-hidden="true" />}
            {uploading ? 'Publishing...' : 'Publish video'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
