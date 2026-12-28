import React from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  FormGroup,
  Paper,
  Popover,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import FilterListIcon from "@mui/icons-material/FilterList";
import HistoryIcon from "@mui/icons-material/History";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import dayjs from "dayjs";
import {
  TableHeaderSkeleton,
  TableSkeleton,
} from "../../components/Skeletons/SkeletonComponents";
import {
  formatLastLoadFilterLabel,
  type InactiveCustomerRow,
} from "../../utils/inactiveCustomers";

const formatCount = (value: number): string =>
  Math.round(value).toLocaleString("en-US");

const ROW_HEIGHT = 33;
const OVERSCAN = 8;

type PreparedRow = InactiveCustomerRow & {
  lastTransactionLabel: string;
};

type InactiveCustomersPanelProps = {
  rows: InactiveCustomerRow[];
  loading: boolean;
  error: string | null;
  darkMode: boolean;
};

const LoadsHistoryIcon = React.memo(function LoadsHistoryIcon({
  row,
}: {
  row: InactiveCustomerRow;
}) {
  return (
    <Tooltip
      title={
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 0.35,
            fontSize: "0.875rem",
          }}
        >
          <strong>Past 2 years</strong>
          {row.loadsByYear.length === 0 ? (
            <span>No loads in the past 2 years.</span>
          ) : (
            row.loadsByYear.map((entry) => (
              <span key={`${row.customerId}-${entry.year}`}>
                {entry.year}: {formatCount(entry.loads)} load
                {entry.loads === 1 ? "" : "s"}
              </span>
            ))
          )}
        </Box>
      }
      arrow
    >
      <Box
        component="span"
        sx={{
          width: 18,
          height: 18,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#1d9a72",
          cursor: "pointer",
          flexShrink: 0,
        }}
      >
        <HistoryIcon sx={{ fontSize: 16 }} />
      </Box>
    </Tooltip>
  );
});

const InactiveCustomersPanel = React.memo(function InactiveCustomersPanel({
  rows,
  loading,
  error,
  darkMode,
}: InactiveCustomersPanelProps) {
  const headingColor = darkMode ? "#eef5ff" : "#0d213f";
  const titleColor = darkMode ? "#c7d3e0" : "#7f95ad";
  const tableHeadBg = darkMode ? "#232d39" : "#f5f8fc";
  const tableHeadColor = darkMode ? "#e7f0fa" : "#3b5b7a";
  const tableCellColor = darkMode ? "#d8e2ee" : "#17304f";
  const tableTotalValueColor = darkMode ? "#42a5f5" : "#1976d2";
  const surfaceColor = darkMode ? "#1b222c" : "#fbfcfe";
  const borderColor = darkMode ? "#2b3440" : "#edf1f5";

  const [filterAnchor, setFilterAnchor] = React.useState<HTMLElement | null>(
    null,
  );
  const [hiddenKeys, setHiddenKeys] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [scrollTop, setScrollTop] = React.useState(0);
  const [viewportHeight, setViewportHeight] = React.useState(280);
  const [rowHeight, setRowHeight] = React.useState(ROW_HEIGHT);
  const tableContainerRef = React.useRef<HTMLDivElement | null>(null);
  const firstRowRef = React.useRef<HTMLTableRowElement | null>(null);

  const preparedRows = React.useMemo<PreparedRow[]>(
    () =>
      rows.map((row) => ({
        ...row,
        lastTransactionLabel:
          row.lastTransactionDate && dayjs(row.lastTransactionDate).isValid()
            ? dayjs(row.lastTransactionDate).format("MM-DD-YY h:mm A")
            : "-",
      })),
    [rows],
  );

  const filterOptions = React.useMemo(() => {
    const seen = new Set<string>();
    const options: Array<{ key: string; label: string }> = [];
    for (const row of preparedRows) {
      const key = row.lastLoadAgo;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      options.push({ key, label: formatLastLoadFilterLabel(key) });
    }
    return options;
  }, [preparedRows]);

  const filteredRows = React.useMemo(() => {
    if (hiddenKeys.size === 0) return preparedRows;
    return preparedRows.filter((row) => !hiddenKeys.has(row.lastLoadAgo));
  }, [hiddenKeys, preparedRows]);

  React.useEffect(() => {
    const node = tableContainerRef.current;
    if (!node) return;
    const update = () => setViewportHeight(node.clientHeight || 280);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, error, filteredRows.length]);

  React.useLayoutEffect(() => {
    const measured = firstRowRef.current?.getBoundingClientRect().height;
    if (measured && Math.abs(measured - rowHeight) > 0.5) {
      setRowHeight(measured);
    }
  }, [filteredRows.length, rowHeight, loading]);

  const startIndex = Math.max(
    0,
    Math.floor(scrollTop / rowHeight) - OVERSCAN,
  );
  const visibleCount =
    Math.ceil(viewportHeight / rowHeight) + OVERSCAN * 2;
  const endIndex = Math.min(filteredRows.length, startIndex + visibleCount);
  const topSpacer = startIndex * rowHeight;
  const bottomSpacer = Math.max(0, (filteredRows.length - endIndex) * rowHeight);
  const visibleRows = filteredRows.slice(startIndex, endIndex);

  const headCellSx = {
    bgcolor: tableHeadBg,
    color: tableHeadColor,
    fontWeight: 700,
    whiteSpace: "nowrap" as const,
  };

  const toggleFilter = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    setScrollTop(0);
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollTop = 0;
    }
  };

  return (
    <Paper
      elevation={0}
      sx={{
        p: { xs: 1.25, sm: 2 },
        mb: 2,
        borderRadius: 3,
        bgcolor: surfaceColor,
        border: `1px solid ${borderColor}`,
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ mb: 1.5, gap: 1, flexWrap: "wrap" }}
      >
        <Stack direction="row" spacing={0.75} alignItems="center">
          <HourglassTopIcon sx={{ color: "#cf8b00", fontSize: 20 }} />
          <Typography
            variant="h6"
            sx={{
              fontWeight: 700,
              color: headingColor,
              fontSize: { xs: "1rem", sm: "1.25rem" },
            }}
          >
            No laundry in the past 7 days
          </Typography>
          <Button
            size="small"
            variant="outlined"
            startIcon={<FilterListIcon />}
            onClick={(event) => setFilterAnchor(event.currentTarget)}
            disabled={loading || Boolean(error) || filterOptions.length === 0}
          >
            Filter
          </Button>
          <Popover
            open={Boolean(filterAnchor)}
            anchorEl={filterAnchor}
            onClose={() => setFilterAnchor(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            transformOrigin={{ vertical: "top", horizontal: "left" }}
            marginThreshold={56}
            slotProps={{
              paper: {
                sx: { maxHeight: 360, overflowY: "auto" },
              },
            }}
          >
            <Box sx={{ px: 1.5, py: 1, minWidth: 160 }}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, display: "block", mb: 0.5 }}
              >
                Last Load
              </Typography>
              <FormGroup>
                {filterOptions.map((option) => (
                  <FormControlLabel
                    key={option.key}
                    sx={{ m: 0 }}
                    control={
                      <Checkbox
                        size="small"
                        checked={!hiddenKeys.has(option.key)}
                        onChange={() => toggleFilter(option.key)}
                      />
                    }
                    label={
                      <Typography variant="body2" sx={{ fontSize: "0.8125rem" }}>
                        {option.label}
                      </Typography>
                    }
                  />
                ))}
              </FormGroup>
            </Box>
          </Popover>
        </Stack>
        {!loading && !error ? (
          <Typography
            variant="body2"
            sx={{ color: titleColor, fontWeight: 700, textAlign: "right" }}
          >
            Customers:{" "}
            <Box component="span" sx={{ color: tableTotalValueColor }}>
              {formatCount(filteredRows.length)}
            </Box>
          </Typography>
        ) : null}
      </Stack>
      {error ? (
        <Alert severity="error" sx={{ mb: 1 }}>
          {error}
        </Alert>
      ) : null}
      {loading ? (
        <TableContainer sx={{ maxHeight: "35vh" }}>
          <Table size="small" stickyHeader>
            <TableHeaderSkeleton columns={5} />
            <TableSkeleton columns={5} rows={5} />
          </Table>
        </TableContainer>
      ) : (
        <TableContainer
          ref={tableContainerRef}
          onScroll={(event) => {
            const nextTop = event.currentTarget.scrollTop;
            const nextStart = Math.max(
              0,
              Math.floor(nextTop / rowHeight) - OVERSCAN,
            );
            if (nextStart === startIndex) return;
            setScrollTop(nextTop);
          }}
          sx={{ maxHeight: "35vh" }}
        >
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell sx={headCellSx}>Customer</TableCell>
                <TableCell sx={headCellSx}>Last Transaction Date</TableCell>
                <TableCell sx={headCellSx}>Last Load</TableCell>
                <TableCell align="right" sx={headCellSx}>
                  Last Total Load
                </TableCell>
                <TableCell align="right" sx={headCellSx}>
                  Total Loads
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    align="center"
                    sx={{ color: tableCellColor }}
                  >
                    All recent customers brought laundry within 7 days.
                  </TableCell>
                </TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    align="center"
                    sx={{ color: tableCellColor }}
                  >
                    No customers match the selected Last Load filters.
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {topSpacer > 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        sx={{
                          p: 0,
                          border: 0,
                          height: topSpacer,
                          lineHeight: 0,
                        }}
                      />
                    </TableRow>
                  ) : null}
                  {visibleRows.map((row, index) => (
                    <TableRow
                      key={`inactive-${row.customerId}`}
                      ref={index === 0 ? firstRowRef : undefined}
                    >
                      <TableCell sx={{ color: tableCellColor }}>
                        {row.customerName}
                      </TableCell>
                      <TableCell sx={{ color: tableCellColor }}>
                        {row.lastTransactionLabel}
                      </TableCell>
                      <TableCell
                        sx={{
                          color: tableCellColor,
                          whiteSpace: "nowrap",
                          fontWeight: 600,
                        }}
                      >
                        {row.lastLoadAgo}
                      </TableCell>
                      <TableCell align="right" sx={{ color: tableCellColor }}>
                        {formatCount(row.lastTotalLoad)}
                      </TableCell>
                      <TableCell align="right" sx={{ color: tableCellColor }}>
                        <Box
                          sx={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "flex-end",
                            gap: 0.75,
                            width: "100%",
                          }}
                        >
                          <span>{formatCount(row.totalLoads2Years)}</span>
                          <LoadsHistoryIcon row={row} />
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                  {bottomSpacer > 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        sx={{
                          p: 0,
                          border: 0,
                          height: bottomSpacer,
                          lineHeight: 0,
                        }}
                      />
                    </TableRow>
                  ) : null}
                </>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Paper>
  );
});

export default InactiveCustomersPanel;
