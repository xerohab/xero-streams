import EditorialBadges from "@/components/browse/EditorialBadges";
import React from "react";
import { Layers } from "lucide-react";
import MediaCard from "@/components/browse/MediaCard";
import StatusBadge from "@/components/browse/StatusBadge";
import CardGenres from "@/components/browse/CardGenres";

export default function FranchiseCard({ franchise, itemCount, isUpdated }) {
  const countLabel = itemCount != null ? `${itemCount} ${itemCount === 1 ? "Title" : "Titles"}` : "Collection";

  return (
    <MediaCard
      to={`/franchise?id=${franchise.id}`}
      image={franchise.cover_image}
      alt={franchise.title}
      title={franchise.title}
      FallbackIcon={Layers}
      HoverIcon={Layers}
      meta={[countLabel, <CardGenres key="g" record={franchise} legacyField="category" max={2} />]}
      badges={
        <>
          {isUpdated && <StatusBadge status="UPDATED" />}
          <StatusBadge status="COLLECTION" />
          {franchise.is_requested === true && <StatusBadge status="Viewer Requested" />}<EditorialBadges record={franchise} />
        </>
      }
      popover={{ item: franchise, type: "franchise", isUpdated }}
    />
  );
}