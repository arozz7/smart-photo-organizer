
import React, { useState } from 'react';

interface FaceThumbnailProps {
    src: string;
    box?: { x: number; y: number; width: number; height: number; }; // Pixel coordinates relative to the image source
    originalImageWidth?: number; // The width of the original image the box coords correspond to
    alt?: string;
    className?: string;
    useServerCrop?: boolean; // If true, treats src as pre-cropped (no CSS crop), but fallbackSrc as needing CSS crop
}

const FaceThumbnail = React.memo<FaceThumbnailProps & { fallbackSrc?: string }>(function FaceThumbnail({ src, fallbackSrc, box, originalImageWidth, alt, className, useServerCrop }: FaceThumbnailProps & { fallbackSrc?: string }) {
    const [style, setStyle] = useState<React.CSSProperties>({
        opacity: 0, // Hide until loaded and positioned
        width: '100%',
        height: '100%',
        objectFit: 'cover' // Default fallback
    });

    // Fallback state
    const [currentSrc, setCurrentSrc] = useState(src);
    const [hasRetried, setHasRetried] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    // Update src if prop changes (reset retry)
    if (src !== currentSrc) {
        setCurrentSrc(src);
        setHasRetried(false);
        setIsLoading(true);
        setStyle(prev => ({ ...prev, opacity: 0 }));
    }

    const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
        setIsLoading(false);

        // If using fallback, we assume it's NOT server cropped (it's the full thumbnail)
        const isServerCropped = useServerCrop && !hasRetried;

        if (!box || isServerCropped) {
            // No box, just show full image (or server crop)
            setStyle({ opacity: 1, width: '100%', height: '100%', objectFit: 'cover' });
            return;
        }

        const img = e.currentTarget;
        const naturalW = img.naturalWidth;

        if (!naturalW) return;

        // Calculate Scale Factor if using a preview (smaller/larger than original)
        let scale = 1.0;

        // Always calculate scale if we have original dimensions and current != original
        if (originalImageWidth && originalImageWidth > 0 && originalImageWidth !== naturalW) {
            scale = naturalW / originalImageWidth;
        }

        // Apply scale to box coordinates
        const rectW = box.width * scale;
        const rectX = box.x * scale;
        const rectY = box.y * scale;

        // 2. Calculate Scale: Container Width (100%) matches Target Width
        const newWidthPct = (naturalW / rectW) * 100;

        // 3. Calculate Offsets
        const newMarginLeft = -(rectX / rectW) * 100;
        const newMarginTop = -(rectY / rectW) * 100;

        setStyle({
            opacity: 1,
            display: 'block',
            maxWidth: 'none',
            width: `${newWidthPct}%`,
            marginLeft: `${newMarginLeft}%`,
            marginTop: `${newMarginTop}%`,
            height: 'auto'
        });
    };

    // Safety check for empty paths
    // DEBUG: Check params
    if (!originalImageWidth) console.warn('[FaceThumbnail] Missing originalWidth for', src);

    if (!src || src === 'local-resource://' || src.startsWith('local-resource://?')) {
        return <div className={`bg-surface-1 flex items-center justify-center ${className || ''}`}><span className="text-text-tertiary text-[10px]">No Image</span></div>;
    }

    return (
        <div className={`overflow-hidden relative bg-surface-0 ${className || ''}`} style={{ contentVisibility: 'auto', containIntrinsicSize: '300px' }}>
            {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-surface-1 animate-pulse z-10">
                    <svg className="w-5 h-5 text-text-tertiary" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    </svg>
                </div>
            )}
            <img
                decoding="async"
                loading="lazy"
                src={(() => {
                    if (hasRetried && fallbackSrc) return fallbackSrc;

                    const separator = src.includes('?') ? '&' : '?';
                    let finalSrc = `${src}${separator}silent_404=true`;

                    if (originalImageWidth) {
                        finalSrc += `&originalWidth=${originalImageWidth}`;
                    }

                    if (useServerCrop) {
                        if (box) {
                            finalSrc += `&box=${box.x},${box.y},${box.width},${box.height}`;
                        }
                        // Request standard thumbnail size to prevent loading full res crops for large faces
                        finalSrc += `&hq=true&width=300`;
                    }

                    return finalSrc;
                })()}
                alt={alt || "Face thumbnail"}
                onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth === 1 && img.naturalHeight === 1) {
                        if (fallbackSrc && !hasRetried) {
                            setHasRetried(true);
                            // Keep Loading true until fallback loads
                            return;
                        }
                        setIsLoading(false);
                        setStyle({ ...style, opacity: 1, border: '2px solid red' });
                        return;
                    }
                    handleLoad(e);
                }}
                onError={(_e) => {
                    if (fallbackSrc && !hasRetried) {
                        setHasRetried(true);
                        return;
                    }
                    setIsLoading(false);
                    console.error('[FaceThumbnail] Failed to load:', src);
                    if (hasRetried) {
                        console.error('[FaceThumbnail] Fallback also failed:', fallbackSrc);
                    }
                    setStyle({ ...style, opacity: 1, border: '2px solid red' });
                }}
                style={style}
            />
        </div>
    );
});

export default FaceThumbnail;

