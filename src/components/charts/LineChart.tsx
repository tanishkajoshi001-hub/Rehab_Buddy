import React from 'react';

export interface LineChartDataPoint {
  label: string;
  value: number;
  date?: string;
}

export interface LineChartProps {
  data: LineChartDataPoint[];
  title?: string;
  yAxisLabel?: string;
  color?: string;
  showGrid?: boolean;
  height?: number;
  targetValue?: number;
  targetLabel?: string;
}

export const LineChart: React.FC<LineChartProps> = ({
  data,
  title,
  yAxisLabel,
  color = '#146C43',
  showGrid = true,
  height = 200,
  targetValue,
  targetLabel,
}) => {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-gray-400">
        No data available
      </div>
    );
  }

  const maxValue = Math.max(...data.map((d) => d.value), targetValue ?? 0);
  const minValue = Math.min(...data.map((d) => d.value), targetValue ?? maxValue);
  const range = maxValue - minValue || 1;
  const padding = range * 0.1;

  const chartMax = maxValue + padding;
  const chartMin = Math.max(0, minValue - padding);
  const chartRange = chartMax - chartMin;

  const points = data.map((d, i) => ({
    x: (i / (data.length - 1 || 1)) * 100,
    y: ((chartMax - d.value) / chartRange) * 100,
    value: d.value,
    label: d.label,
  }));

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <div className="space-y-2">
      {title && <h4 className="text-sm font-semibold text-gray-700">{title}</h4>}
      <div className="relative" style={{ height: `${height}px` }}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="w-full h-full"
          style={{ overflow: 'visible' }}
        >
          {/* Grid lines */}
          {showGrid &&
            [0, 25, 50, 75, 100].map((y) => (
              <line
                key={y}
                x1="0"
                y1={y}
                x2="100"
                y2={y}
                stroke="#E5E7EB"
                strokeWidth="0.5"
                vectorEffect="non-scaling-stroke"
              />
            ))}

          {/* Target line */}
          {targetValue !== undefined && (
            <line
              x1="0"
              y1={((chartMax - targetValue) / chartRange) * 100}
              x2="100"
              y2={((chartMax - targetValue) / chartRange) * 100}
              stroke="#F59E0B"
              strokeWidth="1"
              strokeDasharray="4 2"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Area under the line */}
          <path
            d={`${pathD} L 100 100 L 0 100 Z`}
            fill={color}
            fillOpacity="0.1"
            vectorEffect="non-scaling-stroke"
          />

          {/* Line */}
          <path
            d={pathD}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />

          {/* Data points */}
          {points.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r="1.5"
              fill={color}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>

        {/* Y-axis labels */}
        <div className="absolute left-0 top-0 bottom-0 flex flex-col justify-between text-[10px] text-gray-500 -ml-10 w-8 text-right">
          <span>{Math.round(chartMax)}</span>
          <span>{Math.round((chartMax + chartMin) / 2)}</span>
          <span>{Math.round(chartMin)}</span>
        </div>

        {/* X-axis labels */}
        <div className="absolute -bottom-5 left-0 right-0 flex justify-between text-[10px] text-gray-500">
          {data.map((d, i) => {
            if (i === 0 || i === data.length - 1 || i === Math.floor(data.length / 2)) {
              return (
                <span key={i} style={{ width: '50px', textAlign: 'center' }}>
                  {d.label}
                </span>
              );
            }
            return null;
          })}
        </div>
      </div>

      {/* Legend */}
      {(yAxisLabel || targetLabel) && (
        <div className="flex items-center gap-4 text-xs text-gray-600 mt-4">
          {yAxisLabel && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5" style={{ backgroundColor: color }} />
              <span>{yAxisLabel}</span>
            </div>
          )}
          {targetValue !== undefined && targetLabel && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-0.5 border-t-2 border-dashed border-orange-500" />
              <span>{targetLabel}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
