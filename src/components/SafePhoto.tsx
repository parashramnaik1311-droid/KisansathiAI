"use client";

import React, { useState } from "react";

const FALLBACK_AGRI_PHOTO =
  "https://images.unsplash.com/photo-1560493676-04071c5f467b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=800";

interface SafePhotoProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  imgRef?: React.Ref<HTMLImageElement>;
}

export default function SafePhoto({
  src,
  alt,
  imgRef,
  className = "",
  ...rest
}: SafePhotoProps) {
  const [imgSrc, setImgSrc] = useState(src);

  React.useEffect(() => {
    setImgSrc(src);
  }, [src]);

  return (
    <img
      ref={imgRef}
      src={imgSrc}
      alt={alt}
      onError={() => {
        if (imgSrc !== FALLBACK_AGRI_PHOTO) {
          setImgSrc(FALLBACK_AGRI_PHOTO);
        }
      }}
      className={className}
      {...rest}
    />
  );
}
