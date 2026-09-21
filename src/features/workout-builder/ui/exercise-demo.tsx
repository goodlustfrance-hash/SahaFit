"use client";

import { useState } from "react";

interface ExerciseDemoProps {
  /** URL of the start position photo. When it ends with "/0.jpg", the end position photo "/1.jpg" is animated on top. */
  imageUrl: string;
  alt: string;
  className?: string;
}

/**
 * Animated exercise demonstration built from the two photos of the open exercise dataset
 * (start and end positions), played like a two-frame GIF.
 */
export function ExerciseDemo({ imageUrl, alt, className }: ExerciseDemoProps) {
  const [endFrameFailed, setEndFrameFailed] = useState(false);
  const endFrameUrl = imageUrl.endsWith("/0.jpg") ? `${imageUrl.slice(0, -"0.jpg".length)}1.jpg` : null;

  return (
    <div className={`relative h-full w-full overflow-hidden bg-black ${className ?? ""}`}>
      <img alt={alt} className="absolute inset-0 h-full w-full object-contain" loading="lazy" src={imageUrl} />
      {endFrameUrl && !endFrameFailed && (
        <img
          alt=""
          aria-hidden="true"
          className="exercise-demo-end-frame absolute inset-0 h-full w-full object-contain"
          loading="lazy"
          onError={() => setEndFrameFailed(true)}
          src={endFrameUrl}
        />
      )}
    </div>
  );
}
