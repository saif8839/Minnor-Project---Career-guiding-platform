import { useState } from 'react';
import { Play, VideoOff } from 'lucide-react';
import { mentorEmbedUrl } from '../utils/mentorVideo';
import Button from './ui/Button';
import Card from './ui/Card';
import Dialog from './ui/Dialog';

export default function ExpertCard({ expert }) {
  const [showVideo, setShowVideo] = useState(false);

  const embedUrl = mentorEmbedUrl(expert.videoUrl);

  const initials =
    expert.avatar && expert.avatar.length <= 3
      ? expert.avatar
      : expert.name
          ?.split(' ')
          .filter(Boolean)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'M';

  return (
    <>
      <Card className="flex flex-col gap-4 p-5" id={`expert-card-${expert._id}`}>
        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-white/10 bg-[linear-gradient(140deg,#D43D40_0%,#851919_100%)] text-lg font-bold text-white shadow-crimson">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base font-bold text-text-primary">{expert.name}</h3>
            <p className="text-body-sm font-medium text-coral">{expert.field}</p>
          </div>
        </div>

        {/* Bio */}
        {expert.bio && (
          <p className="line-clamp-3 text-body-sm leading-relaxed text-text-secondary">
            {expert.bio}
          </p>
        )}

        {/* Action */}
        <Button
          variant={showVideo ? 'secondary' : 'primary'}
          size="md"
          disabled={!embedUrl}
          onClick={() => setShowVideo(true)}
          className="mt-auto w-full"
          id={`watch-video-btn-${expert._id}`}
        >
          {embedUrl ? (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              Watch Video
            </>
          ) : (
            <>
              <VideoOff className="h-4 w-4" aria-hidden="true" />
              Video unavailable
            </>
          )}
        </Button>
      </Card>

      <Dialog
        open={showVideo && Boolean(embedUrl)}
        onClose={() => setShowVideo(false)}
        title={expert.name}
        description={expert.field}
        size="lg"
      >
        {embedUrl && (
          <div className="aspect-video overflow-hidden rounded-xl border border-border bg-black">
            <iframe
              src={embedUrl}
              title={`${expert.name} mentor video`}
              className="h-full w-full"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            />
          </div>
        )}
      </Dialog>
    </>
  );
}
