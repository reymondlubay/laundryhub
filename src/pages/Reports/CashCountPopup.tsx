import React from "react";
import { createPortal } from "react-dom";
import {
  Box,
  Button,
  Grid,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import {
  CASH_DENOMINATIONS,
  parseCashCount,
  sanitizeMoneyFieldInput,
  sumCashCountWithAnyAmount,
  type CashDenomination,
  type CashDenominationCounts,
} from "./cashCountDenominations";

const formatPeso = (value: number): string =>
  `₱${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const getTopInset = (): number => {
  const banner = document.querySelector('[role="status"]');
  if (!(banner instanceof HTMLElement)) return 8;
  const rect = banner.getBoundingClientRect();
  return rect.height > 0 ? Math.ceil(rect.bottom) + 8 : 8;
};

const POPUP_GAP = 8;

type CashCountPopupProps = {
  open: boolean;
  /** Field the popup is opened from; used for initial placement. */
  anchorRef?: React.RefObject<HTMLElement | null>;
  counts: CashDenominationCounts;
  anyAmount: string;
  onAnyAmountChange: (value: string) => void;
  onCountsChange: (counts: CashDenominationCounts) => void;
  onClearAll: () => void;
  onClose: () => void;
};

const CashCountPopup: React.FC<CashCountPopupProps> = ({
  open,
  anchorRef,
  counts,
  anyAmount,
  onAnyAmountChange,
  onCountsChange,
  onClearAll,
  onClose,
}) => {
  const paperRef = React.useRef<HTMLDivElement>(null);
  const headerRef = React.useRef<HTMLDivElement>(null);
  const positionRef = React.useRef({ x: 0, y: 0 });
  const dragRef = React.useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [position, setPosition] = React.useState({ x: 0, y: 0 });
  const [placed, setPlaced] = React.useState(false);

  const updatePosition = React.useCallback((next: { x: number; y: number }) => {
    positionRef.current = next;
    setPosition(next);
  }, []);

  const total = sumCashCountWithAnyAmount(counts, anyAmount);

  const placeInitially = React.useCallback(() => {
    const width = paperRef.current?.offsetWidth ?? 520;
    const height = paperRef.current?.offsetHeight ?? 320;
    const minY = getTopInset();
    const maxY = Math.max(minY, window.innerHeight - height - 8);
    const anchor = anchorRef?.current?.getBoundingClientRect();

    let x: number;
    let y: number;

    if (anchor) {
      x = clamp(
        anchor.right - width,
        8,
        Math.max(8, window.innerWidth - width - 8),
      );
      const aboveY = anchor.top - height - POPUP_GAP;
      const belowY = anchor.bottom + POPUP_GAP;
      if (aboveY >= minY) {
        y = clamp(aboveY, minY, maxY);
      } else if (belowY <= maxY) {
        y = clamp(belowY, minY, maxY);
      } else {
        y = clamp(aboveY, minY, maxY);
      }
    } else {
      x = clamp(window.innerWidth - width - 24, 8, Math.max(8, window.innerWidth - width - 8));
      y = clamp(minY, minY, maxY);
    }

    updatePosition({ x, y });
    setPlaced(true);
  }, [anchorRef, updatePosition]);

  React.useLayoutEffect(() => {
    if (!open) {
      setPlaced(false);
      return;
    }
    placeInitially();
  }, [open, placeInitially]);

  React.useEffect(() => {
    if (!open) return;
    const header = headerRef.current;
    if (!header) return;

    const moveTo = (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      if (!drag) return;
      const width = paperRef.current?.offsetWidth ?? 520;
      const height = paperRef.current?.offsetHeight ?? 320;
      const minY = getTopInset();
      const next = {
        x: clamp(
          drag.origX + (clientX - drag.startX),
          8,
          Math.max(8, window.innerWidth - width - 8),
        ),
        y: clamp(
          drag.origY + (clientY - drag.startY),
          minY,
          Math.max(minY, window.innerHeight - height - 8),
        ),
      };
      updatePosition(next);
    };

    const startDrag = (
      clientX: number,
      clientY: number,
      target: EventTarget | null,
    ) => {
      if ((target as HTMLElement | null)?.closest("button")) return;
      dragRef.current = {
        startX: clientX,
        startY: clientY,
        origX: positionRef.current.x,
        origY: positionRef.current.y,
      };
    };

    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      startDrag(event.clientX, event.clientY, event.target);
    };

    const onMouseMove = (event: MouseEvent) => {
      moveTo(event.clientX, event.clientY);
    };

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      startDrag(touch.clientX, touch.clientY, event.target);
    };

    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      event.preventDefault();
      moveTo(touch.clientX, touch.clientY);
    };

    const stopDrag = () => {
      dragRef.current = null;
    };

    header.addEventListener("mousedown", onMouseDown);
    header.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stopDrag);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", stopDrag);
    window.addEventListener("touchcancel", stopDrag);
    return () => {
      header.removeEventListener("mousedown", onMouseDown);
      header.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", stopDrag);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", stopDrag);
      window.removeEventListener("touchcancel", stopDrag);
    };
  }, [open, placed, updatePosition]);

  const handleCountChange = (denom: CashDenomination, raw: string) => {
    if (raw !== "" && !/^\d+$/.test(raw)) return;
    onCountsChange({ ...counts, [denom]: raw });
  };

  const denominationRows = React.useMemo(() => {
    const midpoint = Math.ceil(CASH_DENOMINATIONS.length / 2);
    const left = CASH_DENOMINATIONS.slice(0, midpoint);
    const right = CASH_DENOMINATIONS.slice(midpoint);
    const rowCount = Math.max(left.length, right.length);
    return Array.from({ length: rowCount }, (_, index) => ({
      left: left[index] ?? null,
      right: right[index] ?? null,
    }));
  }, []);

  const renderAnyAmountRow = () => (
    <Stack key="any-amount" direction="row" spacing={0.75} alignItems="center">
      <Typography
        sx={{ width: 40, fontWeight: 700, flexShrink: 0, fontSize: 13 }}
      >
        Any
      </Typography>
      <TextField
        value={anyAmount}
        onChange={(e) =>
          onAnyAmountChange(sanitizeMoneyFieldInput(e.target.value))
        }
        placeholder="0"
        size="small"
        inputProps={{
          inputMode: "decimal",
          "aria-label": "Any additional cash amount",
        }}
        sx={{ flex: 1, minWidth: 0 }}
      />
      <Typography
        sx={{
          width: 72,
          textAlign: "right",
          fontSize: 11,
          color: "text.secondary",
          flexShrink: 0,
        }}
      >
        {formatPeso(parseCashCount(anyAmount))}
      </Typography>
    </Stack>
  );

  const renderDenominationRow = (denom: CashDenomination) => {
    const lineTotal = denom * parseCashCount(counts[denom]);
    return (
      <Stack key={denom} direction="row" spacing={0.75} alignItems="center">
        <Typography
          sx={{ width: 40, fontWeight: 700, flexShrink: 0, fontSize: 13 }}
        >
          {denom.toLocaleString("en-US")}
        </Typography>
        <TextField
          value={counts[denom]}
          onChange={(e) => handleCountChange(denom, e.target.value)}
          placeholder="0"
          size="small"
          inputProps={{
            inputMode: "numeric",
            "aria-label": `${denom} count`,
          }}
          sx={{ flex: 1, minWidth: 0 }}
        />
        <Typography
          sx={{
            width: 72,
            textAlign: "right",
            fontSize: 11,
            color: "text.secondary",
            flexShrink: 0,
          }}
        >
          {formatPeso(lineTotal)}
        </Typography>
      </Stack>
    );
  };

  if (!open) return null;

  return createPortal(
    <Paper
      ref={paperRef}
      elevation={8}
      role="dialog"
      aria-label="Cash count by denomination"
      sx={{
        position: "fixed",
        left: position.x,
        top: position.y,
        zIndex: (theme) => theme.zIndex.modal + 2,
        width: 520,
        maxWidth: "calc(100vw - 16px)",
        maxHeight: "calc(100vh - 56px)",
        visibility: placed ? "visible" : "hidden",
        overflow: "auto",
      }}
    >
      <Box
        ref={headerRef}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          px: 1,
          py: 0.75,
          cursor: "grab",
          userSelect: "none",
          borderBottom: "1px solid",
          borderColor: "divider",
          position: "sticky",
          top: 0,
          bgcolor: "background.paper",
          zIndex: 1,
          "&:active": { cursor: "grabbing" },
        }}
      >
        <DragIndicatorIcon fontSize="small" color="action" />
        <Typography sx={{ fontWeight: 700, flex: 1, fontSize: 14 }}>
          Cash count
        </Typography>
        <IconButton
          size="small"
          aria-label="Close cash count"
          onClick={onClose}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Stack spacing={1.25} sx={{ p: 1.5 }}>
        <Grid container spacing={1.5}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Stack spacing={1}>
              {denominationRows.map((row, index) =>
                row.left != null ? (
                  renderDenominationRow(row.left)
                ) : (
                  <Box key={`left-empty-${index}`} sx={{ height: 40 }} />
                ),
              )}
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Stack spacing={1}>
              {denominationRows.map((row, index) =>
                row.right != null ? (
                  renderDenominationRow(row.right)
                ) : (
                  <React.Fragment key={`any-${index}`}>
                    {renderAnyAmountRow()}
                  </React.Fragment>
                ),
              )}
            </Stack>
          </Grid>
        </Grid>
        <Box
          sx={{
            pt: 0.5,
            borderTop: "1px solid",
            borderColor: "divider",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Typography sx={{ fontWeight: 700 }}>Total</Typography>
          <Typography sx={{ fontWeight: 700 }}>{formatPeso(total)}</Typography>
        </Box>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          onClick={onClearAll}
          sx={{ mt: 0.5 }}
        >
          Clear
        </Button>
      </Stack>
    </Paper>,
    document.body,
  );
};

export default CashCountPopup;
