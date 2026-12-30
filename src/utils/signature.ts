export type SignaturePoint = { x: number; y: number };
export type SignatureStroke = SignaturePoint[];

export function strokesToSvg(
  strokes: SignatureStroke[],
  width: number,
  height: number,
): string {
  const paths = strokes
    .filter((stroke) => stroke.length > 0)
    .map((stroke) => {
      if (stroke.length === 1) {
        const point = stroke[0];
        return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="1.4" fill="#111111" />`;
      }
      const d = stroke
        .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
        .join(' ');
      return `<path d="${d}" fill="none" stroke="#111111" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.max(1, width)} ${Math.max(1, height)}" width="${Math.max(1, width)}" height="${Math.max(1, height)}">${paths}</svg>`;
}

export function isSignatureSvg(value: string | undefined): value is string {
  return Boolean(value && value.includes('<svg') && (value.includes('<path') || value.includes('<circle')));
}
