import { useState } from 'react';
import { FlaskConical, Play, PlayCircle, ShieldCheck, VideoOff } from 'lucide-react';
import { mentorEmbedUrl } from '../utils/mentorVideo';
import { expertInitials, expertProfileLabel, expertProfileSource } from '../utils/expertProfile';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Card from './ui/Card';
import Dialog from './ui/Dialog';

export default function ExpertCard({ expert, index = 0 }) {
  const [showVideo, setShowVideo] = useState(false);

  const embedUrl = mentorEmbedUrl(expert.videoUrl);
  const initials = expertInitials(expert);
  const source = expertProfileSource(expert);
  const sourceLabel = expertProfileLabel(expert);
  const mentorUpload = source === 'mentor';

  const closeVideo = () => setShowVideo(false);

  return (
    <>
      <Card
        className="mentor-card"
        data-profile-source={source}
        data-accent={index % 2}
        id={`expert-card-${expert._id}`}
      >
        <div className="mentor-card__head">
          <span className="mentor-avatar" aria-hidden="true">
            {initials}
          </span>
          <div className="mentor-card__identity">
            <h3>{expert.name}</h3>
            {expert.field && <p className="mentor-card__field">{expert.field}</p>}
          </div>
        </div>

        <div className="mentor-card__meta">
          <Badge
            variant={mentorUpload ? 'success' : 'outline'}
            size="sm"
            icon={mentorUpload ? ShieldCheck : FlaskConical}
          >
            {sourceLabel}
          </Badge>
        </div>

        {expert.bio ? (
          <p className="mentor-card__bio">{expert.bio}</p>
        ) : (
          <p className="mentor-card__bio mentor-card__bio--empty">
            No biography was added for this profile.
          </p>
        )}

        <div className="mentor-card__footer">
          <Button
            variant={embedUrl ? 'primary' : 'secondary'}
            size="md"
            disabled={!embedUrl}
            onClick={() => setShowVideo(true)}
            className="w-full"
            id={`watch-video-btn-${expert._id}`}
            aria-haspopup="dialog"
          >
            {embedUrl ? (
              <>
                <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                Watch video
              </>
            ) : (
              <>
                <VideoOff className="h-4 w-4" aria-hidden="true" />
                Video unavailable
              </>
            )}
          </Button>
        </div>
      </Card>

      <Dialog
        open={showVideo && Boolean(embedUrl)}
        onClose={closeVideo}
        title={expert.name}
        description={
          <>
            {expert.field}
            <span className="mentor-dialog__dot" aria-hidden="true">
              ·
            </span>
            {sourceLabel}
          </>
        }
        eyebrow={
          <span className="mentor-dialog__eyebrow">
            <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Mentor video
          </span>
        }
        leading={
          <span className="mentor-avatar mentor-avatar--sm" aria-hidden="true">
            {initials}
          </span>
        }
        size="lg"
        panelClassName="mentor-dialog"
        footer={
          <>
            <p className="mentor-dialog__note">Plays from YouTube in this dialog.</p>
            <Button variant="secondary" size="sm" onClick={closeVideo} id="close-video-dialog-btn">
              Close
            </Button>
          </>
        }
      >
        {embedUrl && (
          <div className="mentor-dialog__stage">
            <div className="mentor-dialog__frame">
              <iframe
                src={embedUrl}
                title={`${expert.name} mentor video`}
                className="h-full w-full"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              />
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
