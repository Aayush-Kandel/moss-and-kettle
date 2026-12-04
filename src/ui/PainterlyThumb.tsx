interface PainterlyThumbProps {
  src: string;
  alt?: string;
  locked?: boolean;
  size?: number;
}

export function PainterlyThumb({
  src,
  alt = '',
  locked = false,
  size = 46,
}: PainterlyThumbProps) {
  return (
    <span
      className={`journal-thumb ${locked ? 'locked' : ''}`}
      style={{ inlineSize: size, blockSize: size }}
      aria-hidden={alt ? undefined : true}
    >
      {src ? <img src={src} alt={alt} draggable={false} /> : null}
    </span>
  );
}
