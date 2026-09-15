'use client';

interface BarChartProps {
  data: Array<{ label: string; value: number }>;
  height?: number;
  formatValue?: (value: number) => string;
}

export function BarChart({ data, height = 160, formatValue }: BarChartProps) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const barWidth = Math.min(34, Math.max(10, 480 / data.length - 8));
  const chartWidth = data.length * (barWidth + 8) + 12;

  return (
    <div className="overflow-x-auto" dir="ltr">
      <svg
        width={chartWidth}
        height={height + 28}
        role="img"
        aria-label="bar chart"
        className="mx-auto"
      >
        {[0, 0.5, 1].map((f) => (
          <line
            key={f}
            x1={0}
            x2={chartWidth}
            y1={height - height * f}
            y2={height - height * f}
            stroke="#E2E8F0"
            strokeWidth={1}
          />
        ))}
        {data.map((d, i) => {
          const barHeight = (d.value / max) * height;
          const x = 12 + i * (barWidth + 8);
          const y = height - barHeight;
          return (
            <g key={d.label}>
              <rect x={x} y={y} width={barWidth} height={Math.max(barHeight, 2)} rx={4} fill="#2563EB" />
              <text x={x + barWidth / 2} y={height + 14} textAnchor="middle" fontSize={9} fill="#64748B">
                {d.label}
              </text>
              <title>
                {d.label}: {formatValue ? formatValue(d.value) : String(d.value)}
              </title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
