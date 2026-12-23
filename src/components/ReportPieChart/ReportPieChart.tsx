import React from "react";
import { Box, Stack, Typography } from "@mui/material";

export type ReportPieChartSlice = {
  label: string;
  value: number;
};

type ReportPieChartProps = {
  title: string;
  slices: ReportPieChartSlice[];
  height?: number;
  formatValue?: (value: number) => string;
};

const SLICE_COLORS = [
  "#5aa2ff",
  "#f59e0b",
  "#34d399",
  "#f472b6",
  "#a78bfa",
  "#38bdf8",
  "#fb923c",
  "#4ade80",
  "#e879f9",
  "#94a3b8",
];

const defaultFormat = (value: number): string =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const polarToCartesian = (
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
) => {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
};

const describeSlice = (
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
): string => {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x} ${start.y}`,
    `A ${radius} ${radius} 0 ${largeArc} 0 ${end.x} ${end.y}`,
    "Z",
  ].join(" ");
};

const ReportPieChart: React.FC<ReportPieChartProps> = ({
  title,
  slices,
  height = 320,
  formatValue = defaultFormat,
}) => {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);

  const prepared = React.useMemo(() => {
    const positive = slices.filter((s) => s.value > 0);
    const total = positive.reduce((sum, s) => sum + s.value, 0);
    return {
      slices: positive,
      total,
    };
  }, [slices]);

  const segments = React.useMemo(() => {
    if (prepared.total <= 0) return [];
    let angle = 0;
    return prepared.slices.map((slice, index) => {
      const pct = (slice.value / prepared.total) * 100;
      const sweep = (slice.value / prepared.total) * 360;
      const start = angle;
      const end = angle + sweep;
      angle = end;
      return { ...slice, pct, start, end, colorIndex: index };
    });
  }, [prepared]);

  const cx = 140;
  const cy = height / 2;
  const radius = Math.min(120, height / 2 - 24);

  return (
    <Box>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
        {title}
      </Typography>
      {segments.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No expense amounts to chart.
        </Typography>
      ) : (
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          alignItems={{ xs: "center", md: "flex-start" }}
        >
          <Box
            sx={{
              borderRadius: 2,
              overflow: "hidden",
              bgcolor: "#0f1318",
              border: "1px solid rgba(255,255,255,0.08)",
              width: { xs: "100%", md: 280 },
              maxWidth: 280,
            }}
          >
            <svg
              viewBox={`0 0 280 ${height}`}
              width="100%"
              height={height}
              role="img"
              aria-label={title}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect width={280} height={height} fill="#0f1318" />
              {segments.map((seg, i) => (
                <path
                  key={seg.label}
                  d={describeSlice(cx, cy, radius, seg.start, seg.end)}
                  fill={SLICE_COLORS[seg.colorIndex % SLICE_COLORS.length]}
                  stroke="#0f1318"
                  strokeWidth={hoverIdx === i ? 2 : 1}
                  opacity={hoverIdx === null || hoverIdx === i ? 1 : 0.45}
                  onMouseEnter={() => setHoverIdx(i)}
                />
              ))}
            </svg>
          </Box>
          <Box
            sx={{
              flex: 1,
              minWidth: 0,
              maxHeight: height,
              overflowY: "auto",
              pr: 0.5,
            }}
          >
            {segments.map((seg, i) => (
              <Stack
                key={seg.label}
                direction="row"
                spacing={1}
                alignItems="flex-start"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                sx={{
                  py: 0.5,
                  px: 0.5,
                  borderRadius: 1,
                  bgcolor: hoverIdx === i ? "action.hover" : "transparent",
                }}
              >
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: "2px",
                    mt: "4px",
                    flexShrink: 0,
                    bgcolor: SLICE_COLORS[i % SLICE_COLORS.length],
                  }}
                />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {seg.label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {formatValue(seg.value)} ({seg.pct.toFixed(1)}%)
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Box>
        </Stack>
      )}
    </Box>
  );
};

export default ReportPieChart;