import {expectedPublishLabel} from '@/lib/upcomingRelease';
import EditorialBadges from "@/components/browse/EditorialBadges";
import { hasPlaybackSource } from "@/lib/parentalControls";
import React from "react";
import { useNavigate } from "react-router-dom";
import { Film, Play } from "lucide-react";
import MediaCard from "@/components/browse/MediaCard";
import StatusBadge from "@/components/browse/StatusBadge";
import CardGenres from "@/components/browse/CardGenres";
import { isRecentlyUpdated, toActivityTimestamp } from "@/lib/activityUtils";

export default function VideoCard({ video, isUpdated, showTitle }) {
  const navigate = useNavigate();

  if (!video) return null;
  const isComingSoon = video.coming_soon || !hasPlaybackSource(video);
  const href = video.series_id ? `/watch?id=${video.id}` : `/movie?id=${video.id}`;

  const handleClick = (e) => {
    e.preventDefault();
    if (isComingSoon && video.content_type === "movie") navigate(`/movie?id=${video.id}`);
    else navigate(href);
  };

  const year = video.release_year || (video.release_date ? new Date(video.release_date).getFullYear() : null);

  return (
    <MediaCard
      to={href}
      onClick={handleClick}
      image={video.thumbnail_url}
      alt={video.title}
      title={video.title}
      FallbackIcon={Film}
      HoverIcon={Play}
      meta={video.coming_soon?[showTitle ? `${showTitle}${video.season_number?` · S${video.season_number}`:''}${video.episode_number?` E${video.episode_number}`:''}` : year]:[year, video.duration, <CardGenres key="g" record={video} max={2} />]}
      releaseLabel={video.coming_soon?expectedPublishLabel(video):undefined}
      badges={
        <>
          {isUpdated && <StatusBadge status={isRecentlyUpdated(toActivityTimestamp(video.created_date)) ? "NEW" : "UPDATED"} />}
          {video.episode_number && video.content_type === "episode" && <StatusBadge status={`Ep ${video.episode_number}`} />}
          {video.is_requested === true && <StatusBadge status="Viewer Requested" />}<EditorialBadges record={video} />
          {isComingSoon && <StatusBadge status={video.coming_soon ? "Coming Soon" : "Unavailable"} />}
        </>
      }
      popover={{ item: video, type: "video", isUpdated }}
    />
  );
}