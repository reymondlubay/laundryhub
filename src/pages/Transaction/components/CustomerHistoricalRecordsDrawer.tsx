import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  CircularProgress,
  Drawer,
  IconButton,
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
import CloseIcon from "@mui/icons-material/Close";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import dayjs from "dayjs";
import transactionService, {
  type Transaction,
} from "../../../services/transactionService";
import addonsPricingService, {
  DEFAULT_ADDONS_PRICING,
  type AddonsPricing,
} from "../../../services/addonsPricingService";
import {
  buildCustomerTransactionHistoryRow,
  formatTransactionDateReceivedParts,
  formatTransactionListCell,
  toMixedFraction,
  type CustomerTransactionHistoryRow,
} from "../../../utils/transactionListRow";
import { UI_TEXT } from "../../../constants/messages";
import {
  getCustomerMonthlyLoadRank,
  type CustomerMonthlyLoadRank,
} from "../../../utils/customerMonthlyLoadRank";

const HISTORY_YEARS = 2;

const formatKgOneLine = (kg: number): string =>
  toMixedFraction(kg).replace(/ /g, "\u00A0");

const STACK_SX = {
  display: "flex",
  flexDirection: "column" as const,
  gap: 1.5,
  justifyContent: "center",
  width: "100%",
};

const STACK_LINE_SX = {
  display: "flex",
  alignItems: "center",
  minHeight: 28,
  lineHeight: 1.3,
};

const KG_STACK_LINE_SX = {
  ...STACK_LINE_SX,
  whiteSpace: "nowrap" as const,
};

const HistoryDateCell: React.FC<{ value: string | null | undefined }> = ({
  value,
}) => {
  const parts = formatTransactionDateReceivedParts(value);
  if (!parts) return <>-</>;
  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        lineHeight: 1.45,
        whiteSpace: "nowrap",
      }}
    >
      <span>{parts.date}</span>
      <span>{parts.time}</span>
    </Box>
  );
};

const TOOLTIP_SLOT_PROPS = {
  tooltip: {
    sx: {
      fontSize: "0.95rem",
      lineHeight: 1.45,
      maxWidth: 380,
      py: 0.75,
      px: 1.25,
    },
  },
} as const;

export type CustomerHistoricalRecordsDrawerProps = {
  open: boolean;
  customerId: string | null;
  customerName: string;
  onClose: () => void;
};

const CustomerHistoricalRecordsDrawer: React.FC<
  CustomerHistoricalRecordsDrawerProps
> = ({ open, customerId, customerName, onClose }) => {
  const [addonsPricing, setAddonsPricing] =
    useState<AddonsPricing>(DEFAULT_ADDONS_PRICING);
  const [historyTransactions, setHistoryTransactions] = useState<
    Transaction[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [monthlyRank, setMonthlyRank] =
    useState<CustomerMonthlyLoadRank | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pricing = await addonsPricingService.get();
        if (!cancelled) setAddonsPricing(pricing);
      } catch {
        if (!cancelled) setAddonsPricing(DEFAULT_ADDONS_PRICING);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open || !customerId) {
      setHistoryTransactions([]);
      setMonthlyRank(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const fromDate = dayjs()
          .subtract(HISTORY_YEARS, "year")
          .format("YYYY-MM-DD");
        const toDate = dayjs().format("YYYY-MM-DD");
        const monthStart = dayjs().startOf("month").format("YYYY-MM-DD");
        const monthEnd = dayjs().endOf("month").format("YYYY-MM-DD");

        // Customer history is scoped to this customer + 2 years.
        // Month fetch is scoped to current calendar month only (for rank).
        const [transactions, monthTransactions] = await Promise.all([
          transactionService.getAll({
            customerId,
            fromDate,
            toDate,
          }),
          transactionService.getAll({
            fromDate: monthStart,
            toDate: monthEnd,
          }),
        ]);
        if (cancelled) return;
        setHistoryTransactions(transactions);
        setMonthlyRank(
          getCustomerMonthlyLoadRank(monthTransactions, customerId),
        );
      } catch (err: unknown) {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : "Failed to load customer history.";
        setError(message);
        setHistoryTransactions([]);
        setMonthlyRank(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, customerId]);

  const rows = useMemo<CustomerTransactionHistoryRow[]>(
    () =>
      historyTransactions.map((tx) =>
        buildCustomerTransactionHistoryRow(tx, addonsPricing),
      ),
    [historyTransactions, addonsPricing],
  );

  const title = useMemo(
    () => `${customerName} Historical records (${HISTORY_YEARS} yrs)`,
    [customerName],
  );

  const historyTotals = useMemo(() => {
    let totalKg = 0;
    let totalLoads = 0;
    for (const row of rows) {
      totalKg += Number(row.kg || 0);
      totalLoads += Number(row.loads || 0);
    }
    return { totalKg, totalLoads };
  }, [rows]);

  const totalsSummary = useMemo(() => {
    const { totalKg, totalLoads } = historyTotals;
    const kgText =
      totalKg > 0 ? formatKgOneLine(totalKg) : totalKg === 0 ? "0" : "-";
    const loadsText =
      totalLoads > 0 ? String(totalLoads) : totalLoads === 0 ? "0" : "-";
    return {
      prefix: `KG:${kgText} | Loads:${loadsText}`,
      monthlyRank,
    };
  }, [historyTotals, monthlyRank]);

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      sx={{ zIndex: (theme) => theme.zIndex.modal + 2 }}
      slotProps={{
        paper: {
          sx: {
            width: { xs: "100%", sm: "min(960px, 92vw)" },
            maxWidth: "100%",
          },
        },
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          p: 2,
          gap: 1.5,
        }}
      >
        <Stack
          direction="row"
          alignItems="flex-start"
          justifyContent="space-between"
          spacing={1}
        >
          <Box sx={{ minWidth: 0, pr: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
              {title}
            </Typography>
            {!loading ? (
              <Typography
                variant="body2"
                component="div"
                sx={{ mt: 0.75, fontWeight: 600, letterSpacing: "0.02em" }}
              >
                {totalsSummary.prefix}
                {totalsSummary.monthlyRank &&
                totalsSummary.monthlyRank.loadsThisMonth > 0 ? (
                  <>
                    {" | "}
                    <Box
                      component="span"
                      sx={{ color: "#f44336", fontWeight: 700 }}
                    >
                      Rank {totalsSummary.monthlyRank.rank}
                    </Box>
                    {` customer ${totalsSummary.monthlyRank.monthLabel} (${totalsSummary.monthlyRank.loadsThisMonth} loads)`}
                  </>
                ) : null}
              </Typography>
            ) : null}
          </Box>
          <IconButton aria-label="Close history" onClick={onClose} edge="end">
            <CloseIcon />
          </IconButton>
        </Stack>

        {error ? <Alert severity="error">{error}</Alert> : null}

        <TableContainer sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
          {loading ? (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                py: 6,
              }}
            >
              <CircularProgress size={36} />
            </Box>
          ) : (
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Date Received</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>KG</TableCell>
                  <TableCell>Load</TableCell>
                  <TableCell>Price</TableCell>
                  <TableCell>Date Loaded</TableCell>
                  <TableCell>Date Paid</TableCell>
                  <TableCell>Date Pickup</TableCell>
                  <TableCell>Notes</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 && !error ? (
                  <TableRow>
                    <TableCell colSpan={9}>
                      <Typography variant="body2" color="text.secondary">
                        No transactions in the last {HISTORY_YEARS} years.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => {
                    const lines =
                      row.loadLines.length > 0
                        ? row.loadLines
                        : [
                            {
                              loadType: "-",
                              kg: row.kg,
                              loads: row.loads,
                            },
                          ];

                    return (
                      <TableRow key={row.id} hover>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          <HistoryDateCell value={row.dateReceived} />
                        </TableCell>
                        <TableCell>
                          <Box sx={STACK_SX}>
                            {lines.map((line, i) => (
                              <Box
                                key={`${row.id}-type-${i}`}
                                sx={STACK_LINE_SX}
                              >
                                {line.loadType}
                                {line.nickname ? (
                                  <Box
                                    component="span"
                                    sx={{
                                      ml: 0.5,
                                      color: "#f44336",
                                      fontWeight: 700,
                                    }}
                                  >
                                    ({line.nickname})
                                  </Box>
                                ) : null}
                              </Box>
                            ))}
                          </Box>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          <Box sx={STACK_SX}>
                            {lines.map((line, i) => (
                              <Box
                                key={`${row.id}-kg-${i}`}
                                sx={KG_STACK_LINE_SX}
                              >
                                {line.kg ? formatKgOneLine(line.kg) : "-"}
                              </Box>
                            ))}
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Box sx={STACK_SX}>
                            {lines.map((line, i) => (
                              <Box
                                key={`${row.id}-load-${i}`}
                                sx={STACK_LINE_SX}
                              >
                                {line.loads || "-"}
                              </Box>
                            ))}
                          </Box>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          {formatTransactionListCell("price", row)}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          <HistoryDateCell value={row.dateLoaded} />
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          <HistoryDateCell value={row.datePaid} />
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          <HistoryDateCell value={row.datePickup} />
                        </TableCell>
                        <TableCell>
                          {row.noteDetails.length === 0 ? (
                            "-"
                          ) : (
                            <Tooltip
                              title={
                                <Box
                                  sx={{
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 0.25,
                                  }}
                                >
                                  {row.noteDetails.map((line) => (
                                    <span key={line}>{line}</span>
                                  ))}
                                </Box>
                              }
                              arrow
                              slotProps={TOOLTIP_SLOT_PROPS}
                            >
                              <Stack
                                direction="row"
                                spacing={0.5}
                                alignItems="center"
                                sx={{
                                  color: "#f44336",
                                  cursor: "pointer",
                                  width: "fit-content",
                                }}
                              >
                                <InfoOutlinedIcon sx={{ fontSize: 22 }} />
                                <Box
                                  component="span"
                                  sx={{ fontWeight: 600, fontSize: "0.85rem" }}
                                >
                                  {UI_TEXT.READ_NOTES}
                                </Box>
                              </Stack>
                            </Tooltip>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Box>
    </Drawer>
  );
};

export default CustomerHistoricalRecordsDrawer;
