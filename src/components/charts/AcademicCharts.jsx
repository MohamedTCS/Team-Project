import { useId, useState } from "react";
import "./AcademicCharts.css";

/**
 * Builds a smooth cubic Bezier SVG path through monotonic-style control points.
 */
function buildSmoothCurvePath(points) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    path += ` C ${midX} ${curr.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
  }
  return path;
}

/**
 * Smooth Midnight Dark area line chart with glowing data points for real semester GPA data.
 */
export function GpaLineChart({
  data = [],
  maxValue = 4.0,
  emptyMessage = "No semester GPA records available yet.",
}) {
  const uid = useId().replace(/:/g, "");
  const areaGradId = `gpa-area-${uid}`;
  const lineGradId = `gpa-line-${uid}`;
  const glowFilterId = `gpa-glow-${uid}`;
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!Array.isArray(data) || data.length === 0) {
    return <div className="chart-empty-state">{emptyMessage}</div>;
  }

  const width = 560;
  const height = 228;
  const padLeft = 42;
  const padRight = 28;
  const padTop = 28;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks = [0, 1, 2, 3, 4];
  if (maxValue >= 5) yTicks.push(5);
  const topYValue = Math.max(maxValue, ...data.map((d) => Number(d.value || 0)), 4);

  const getX = (index) => {
    if (data.length === 1) return padLeft + plotW / 2;
    return padLeft + (index / (data.length - 1)) * plotW;
  };

  const getY = (val) => {
    const clamped = Math.max(0, Math.min(topYValue, Number(val || 0)));
    return padTop + plotH - (clamped / topYValue) * plotH;
  };

  const points = data.map((item, idx) => ({
    ...item,
    x: getX(idx),
    y: getY(item.value),
    numericValue: Number(item.value || 0),
  }));

  const linePath = buildSmoothCurvePath(points);
  const baselineY = padTop + plotH;
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${baselineY} L ${points[0].x} ${baselineY} Z`
      : "";

  return (
    <div className="gpa-chart-wrapper">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="gpa-chart-svg"
        role="img"
        aria-label="GPA Progress across semesters"
      >
        <defs>
          <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#8B5CF6" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#0B1120" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={lineGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>

          <filter id={glowFilterId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle horizontal dashed gridlines & Y labels */}
        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="rgba(148, 163, 184, 0.14)"
                strokeWidth="1"
                strokeDasharray={tick === 0 ? "0" : "4 4"}
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="chart-axis-text"
              >
                {tick.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Gradient Area Fill */}
        {areaPath && <path d={areaPath} fill={`url(#${areaGradId})`} />}

        {/* Smooth Glowing Curve */}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={`url(#${lineGradId})`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#${glowFilterId})`}
          />
        )}

        {/* Glowing Data Nodes & Labels */}
        {points.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={`${pt.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: "pointer" }}
            >
              {/* Soft outer halo */}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 12 : 9}
                fill="rgba(59, 130, 246, 0.22)"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 6.5 : 4.8}
                fill="#0B1120"
                stroke="#60A5FA"
                strokeWidth="2.5"
                filter={`url(#${glowFilterId})`}
              />
              <text
                x={pt.x}
                y={pt.y - 13}
                textAnchor="middle"
                className="chart-value-label"
              >
                {pt.numericValue.toFixed(2)}
              </text>
              <text
                x={pt.x}
                y={height - 10}
                textAnchor="middle"
                className="chart-axis-text"
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && points[hoveredIdx] && (
        <div className="chart-tooltip-bar">
          <strong>{points[hoveredIdx].label}</strong>
          <span>GPA: {points[hoveredIdx].numericValue.toFixed(2)}</span>
          {points[hoveredIdx].meta && <span>{points[hoveredIdx].meta}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * Smooth glowing sparkline for KPI cards (uses real data series only).
 */
export function MiniSparkline({ values = [], color = "#3B82F6" }) {
  const uid = useId().replace(/:/g, "");
  const gradientId = `spark-${uid}`;
  if (!Array.isArray(values) || values.length < 2) {
    return null;
  }

  const width = 94;
  const height = 34;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const pts = values.map((v, idx) => {
    const x = 4 + (idx / (values.length - 1)) * (width - 8);
    const y = height - 4 - ((v - min) / span) * (height - 10);
    return { x, y };
  });

  const line = buildSmoothCurvePath(pts);
  const area = `${line} L ${pts[pts.length - 1].x} ${height} L ${pts[0].x} ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mini-sparkline"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.38" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Horizontal analytics bar chart for real course scores, attendance rates, and role/student analytics.
 */
export function AnalyticsBarChart({
  items = [],
  unit = "%",
  maxValue = 100,
  emptyMessage = "No chart data available yet.",
}) {
  if (!Array.isArray(items) || items.length === 0) {
    return <div className="chart-empty-state">{emptyMessage}</div>;
  }

  const safeMax = Math.max(
    maxValue,
    ...items.map((item) => Number(item.value || 0)),
    1
  );

  return (
    <div className="analytics-bars-list">
      {items.map((item, idx) => {
        const val = Number(item.value || 0);
        const pct = Math.max(0, Math.min(100, (val / safeMax) * 100));
        const barColor = item.color || "#3B82F6";
        return (
          <div className="analytics-bar-row" key={`${item.label}-${idx}`}>
            <div className="analytics-bar-label-wrap">
              <span className="analytics-bar-label" title={item.label}>
                {item.label}
              </span>
              {item.sublabel && (
                <span className="analytics-bar-sublabel">{item.sublabel}</span>
              )}
            </div>
            <div className="analytics-bar-track">
              <div
                className="analytics-bar-fill"
                style={{
                  width: `${pct}%`,
                  background: barColor,
                  boxShadow: pct > 0 ? `0 0 12px ${barColor}55` : "none",
                }}
              />
            </div>
            <span className="analytics-bar-value">
              {item.displayValue ?? `${val}${unit}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}
