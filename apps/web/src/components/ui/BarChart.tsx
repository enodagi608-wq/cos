'use client';

import { useLocale } from 'next-intl';

interface BarChartProps {
  data: Array<{ label: string; value: number }>;
  height?: number;
  formatValue?: (value: number) => string;
}

export function BarChart({ data, height = 160, formatValue }: BarChartProps) {
  const locale = useLocale();
  const isRtl = locale === 'ar';
  const displayData = isRtl ? [...data].reverse() : data;

  const max = Math.max(...displayData.map((d) => d.value), 1);
  const barWidth = Math.min(34, Math.max(10, 480 / displayData.length - 8));
  const chartWidth = displayData.length * (barWidth + 8) + 12;

  return (
    <div className="overflow-x-auto" dir={isRtl ? 'rtl' : 'ltr'}>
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
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth={1}
          />
        ))}
        {displayData.map((d, i) => {
          const barHeight = (d.value / max) * height;
          const x = 12 + i * (barWidth + 8);
          const y = height - barHeight;
          return (
            <g key={d.label}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(barHeight, 2)}
                rx={4}
                className="fill-primary-600 dark:fill-primary-500 hover:opacity-85 transition-opacity"
              />
              <text
                x={x + barWidth / 2}
                y={height + 14}
                textAnchor="middle"
                fontSize={9}
                className="fill-slate-500 dark:fill-slate-400 font-medium"
              >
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
