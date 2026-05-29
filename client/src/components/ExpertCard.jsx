import { useState } from 'react';

export default function ExpertCard({ expert }) {
  const [showVideo, setShowVideo] = useState(false);

  const getEmbedUrl = (url) => {
    if (!url) return '';
    if (url.includes('embed')) return url;
    const match = url.match(/(?:v=|youtu\.be\/)([^&\s]+)/);
    return match ? `https://www.youtube.com/embed/${match[1]}` : url;
  };

  const initials = expert.avatar?.length <= 3
    ? expert.avatar
    : expert.name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="card p-5 flex flex-col gap-4" id={`expert-card-${expert._id}`}>
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-white font-bold text-lg flex-shrink-0 shadow-lg shadow-cyan-500/20">
          {initials}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-white font-bold text-base">{expert.name}</h3>
          <p className="text-cyan-400 text-sm font-medium">{expert.field}</p>
        </div>
      </div>

      {/* Bio */}
      {expert.bio && (
        <p className="text-slate-400 text-sm leading-relaxed line-clamp-3">{expert.bio}</p>
      )}

      {/* Video embed */}
      {showVideo && expert.videoUrl && (
        <div className="rounded-xl overflow-hidden border border-cyan-900/40 aspect-video animate-fade-in-up">
          <iframe
            src={getEmbedUrl(expert.videoUrl)}
            title={`${expert.name} mentor video`}
            className="w-full h-full"
            allowFullScreen
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          />
        </div>
      )}

      {/* Action */}
      <button
        onClick={() => setShowVideo(!showVideo)}
        className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center justify-center gap-2 ${
          showVideo
            ? 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            : 'btn-cyan'
        }`}
        id={`watch-video-btn-${expert._id}`}
      >
        {showVideo ? (
          <><span>✕</span> Close Video</>
        ) : (
          <><span>▶</span> Watch Video</>
        )}
      </button>
    </div>
  );
}
