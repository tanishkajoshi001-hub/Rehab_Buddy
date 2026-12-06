import React from 'react';

export interface BarChartDataPoint {
  label: string;
  value: number;
  color?: string;
}

export interface BarChartProps {
  data: BarChartDataPoint[];
  title?: string;
  maxValue?: number;
  height?: number;
  horizontal?: boolean;
}

export const BarChart: React.FC<BarChartProps> = ({
  data,
  title,
  maxValue,
  height = 200,
  horizontal = false,
}) => {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-gray-400">
        No data available
      </div>
    );
  }

  const max = maxValue ?? Math.max(...data.map((d) => d.value));

  if (horizontal) {
    return (
      <div className="space-y-2">
        {title && <h4 className="text-sm font-semibold text-gray-700">{title}</h4>}
        <div className="space-y-3">
          {data.map((item, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-600 font-medium">{item.label}</span>
                <span className="text-gray-900 font-semibold">{item.value}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2.5">
                <div
                  className="h-2.5 rounded-full transition-all duration-500"
                  style={{
                    width: `${(item.value / max) * 100}%`,
                    backgroundColor: item.color ?? '#146C43',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {title && <h4 className="text-sm font-semibold text-gray-700">{title}</h4>}
      <div className="flex items-end justify-between gap-2" style={{ height: `${height}px` }}>
        {data.map((item, idx) => (
          <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full">
            <div className="flex-1 w-full flex flex-col justify-end">
              <div
                className="w-full rounded-t-lg transition-all duration-500 relative group"
                style={{
                  height: `${(item.value / max) * 100}%`,
                  backgroundColor: item.color ?? '#146C43',
                  minHeight: item.value > 0 ? '4px' : '0',
                }}
              >
                <div className="absolute -top-6 left-1/2 transform -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity text-xs font-semibold text-gray-900 whitespace-nowrap">
                  {item.value}
                </div>
              </div>
            </div>
            <span className="text-xs text-gray-600 text-center">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
