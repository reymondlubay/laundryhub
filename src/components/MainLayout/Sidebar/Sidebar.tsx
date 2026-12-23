import type { ReactNode } from "react";
import { Sidebar, Menu, MenuItem, SubMenu } from "react-pro-sidebar";
import {
  FaArchive,
  FaChartBar,
  FaFileAlt,
  FaMoneyBillWave,
  FaShoppingCart,
  FaWarehouse,
  FaUsers,
} from "react-icons/fa";
import { Box, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { useThemeContext } from "../../ThemeContext/ThemeContext";
import { Link, useLocation } from "react-router-dom";
import CompanyLogo from "../../CompanyLogo/CompanyLogo";
import { appConfig } from "../../../config/app.config";
import route from "../../../constants/route";
import { isAdmin } from "../../../utils/roleAccess";
import "./sidebar.scss";
import { useSidebar } from "./SidebarContext";

type SidebarNavLink = {
  to: string;
  label: string;
};

function SidebarNavGroup({
  label,
  icon,
  pathPrefix,
  activePath,
  items,
  primary,
  text,
}: {
  label: string;
  icon: ReactNode;
  pathPrefix: string;
  activePath: string;
  items: SidebarNavLink[];
  primary: { main: string };
  text: { primary: string };
}) {
  if (items.length === 0) return null;

  const groupActive = activePath.startsWith(pathPrefix);

  if (items.length === 1) {
    const item = items[0];
    return (
      <MenuItem
        component={<Link to={item.to} />}
        icon={icon}
        active={activePath === item.to}
      >
        {item.label}
      </MenuItem>
    );
  }

  return (
    <SubMenu
      label={label}
      icon={icon}
      defaultOpen={groupActive}
      rootStyles={{
        color: groupActive ? primary.main : text.primary,
      }}
    >
      {items.map((item) => (
        <MenuItem
          key={item.to}
          component={<Link to={item.to} />}
          active={activePath === item.to}
        >
          {item.label}
        </MenuItem>
      ))}
    </SubMenu>
  );
}

export default function SidebarMenu() {
  const { darkMode } = useThemeContext();
  const theme = useTheme();
  const { primary, text, background } = theme.palette;
  const { collapsed } = useSidebar();
  const location = useLocation();
  const isAdminUser = isAdmin();

  const activePath = location.pathname;

  return (
    <Sidebar
      collapsed={collapsed}
      backgroundColor={alpha(background.paper, darkMode ? 0.98 : 0.97)}
      className={`sidebar-container ${darkMode ? "dark" : "light"}`}
      rootStyles={{
        transition: "background-color 0.2s ease, color 0.2s ease",
        borderRight: `1px solid ${theme.palette.divider}`,
      }}
    >
      {/* HEADER */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          gap: 1.5,
          px: 2,
          py: 2.5,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <CompanyLogo size={36} />

          {!collapsed && (
            <Typography
              sx={{
                fontWeight: "bold",
                color: primary.main,
                textTransform: "uppercase",
                whiteSpace: "nowrap",
                letterSpacing: 0.5,
              }}
            >
              {appConfig.companyName}
            </Typography>
          )}
        </Box>
      </Box>

      {/* SECTION LABEL */}
      {!collapsed && (
        <Box sx={{ px: 2, mt: 1, mb: 1 }}>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 600,
              textTransform: "uppercase",
              color: text.secondary,
              letterSpacing: 0.5,
            }}
          >
            General
          </Typography>
        </Box>
      )}

      {/* MENU ITEMS */}
      <Menu
        menuItemStyles={{
          button: ({ active }) => ({
            backgroundColor: active
              ? alpha(primary.main, darkMode ? 0.22 : 0.12)
              : "transparent",
            color: active ? primary.main : text.primary,
            borderRadius: 0,
            margin: "1px 6px",
            "&:hover": {
              backgroundColor: alpha(primary.main, darkMode ? 0.16 : 0.1),
              color: primary.main,
            },
          }),
          subMenuContent: {
            backgroundColor: alpha(
              background.default,
              darkMode ? 0.92 : 0.88,
            ),
            borderRadius: 0,
            margin: "1px 6px",
          },
        }}
      >
        <MenuItem
          component={<Link to={route.DASHBOARD} />}
          icon={<FaChartBar />}
          active={activePath === route.DASHBOARD} // ✅ active state
        >
          Dashboard
        </MenuItem>

        <MenuItem
          component={<Link to={route.TRANSACTION} />}
          icon={<FaShoppingCart />}
          active={activePath === route.TRANSACTION}
        >
          Transaction
        </MenuItem>

        <MenuItem
          component={<Link to={route.CUSTOMER} />}
          icon={<FaUsers />}
          active={activePath === route.CUSTOMER}
        >
          Customer
        </MenuItem>

        {isAdminUser ? (
          <SidebarNavGroup
            label="Inventory"
            icon={<FaWarehouse />}
            pathPrefix="/inventory"
            activePath={activePath}
            primary={primary}
            text={text}
            items={[
              { to: route.INVENTORY_ITEMS, label: "Inventory Items" },
              { to: route.INVENTORY_MANAGE, label: "Manage Inventory" },
            ]}
          />
        ) : null}

        <SidebarNavGroup
          label="Expenses"
          icon={<FaMoneyBillWave />}
          pathPrefix="/expenses"
          activePath={activePath}
          primary={primary}
          text={text}
          items={[
            ...(isAdminUser
              ? [{ to: route.EXPENSES_ITEMS, label: "Expense Items" }]
              : []),
            { to: route.EXPENSES_RECORDS, label: "Record Expense" },
          ]}
        />

        {!isAdminUser && (
          <>
            <MenuItem
              component={<Link to={route.REPORT_TRANSACTION} />}
              icon={<FaFileAlt />}
              active={activePath === route.REPORT_TRANSACTION}
            >
              Transaction Report
            </MenuItem>
          </>
        )}

        {isAdminUser ? (
          <SidebarNavGroup
            label="Report"
            icon={<FaFileAlt />}
            pathPrefix="/reports"
            activePath={activePath}
            primary={primary}
            text={text}
            items={[
              { to: route.REPORT_TRANSACTION, label: "Transaction Report" },
              {
                to: route.REPORT_TRANSACTION_SUMMARY,
                label: "Transaction Summary",
              },
              {
                to: route.REPORT_TRANSACTION_GRAPH_SUMMARY,
                label: "Transaction Graph Summary",
              },
              { to: route.REPORT_CUSTOMER, label: "Customer Report" },
              { to: route.INVENTORY_SUMMARY, label: "Inventory Summary" },
              { to: route.REPORT_INVENTORY, label: "Inventory Report" },
              { to: route.REPORT_EXPENSES, label: "Expenses Report" },
              { to: route.REPORT_SALES, label: "Sales Report" },
              {
                to: route.REPORT_SALES_EXPENSE_GRAPH,
                label: "Sales & Expense Graph",
              },
              { to: route.REPORT_COLLECTION, label: "Collection Report" },
              { to: route.REPORT_LOAD, label: "Load Report" },
              {
                to: route.REPORT_RECEIVE_RELEASE,
                label: "Receive / Release Report",
              },
            ]}
          />
        ) : null}
      </Menu>

      {/* EXTRA SECTION */}
      {!collapsed && (
        <Box sx={{ px: 2, mt: 2, mb: 1 }}>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 600,
              textTransform: "uppercase",
              color: text.secondary,
              letterSpacing: 0.5,
            }}
          >
            Extra
          </Typography>
        </Box>
      )}

      <Menu
        menuItemStyles={{
          button: {
            color: text.primary,
            "&:hover": {
              backgroundColor: alpha(primary.main, darkMode ? 0.16 : 0.1),
              color: primary.main,
            },
          },
          subMenuContent: {
            backgroundColor: alpha(
              background.default,
              darkMode ? 0.92 : 0.88,
            ),
            borderRadius: 0,
            margin: "1px 6px",
          },
        }}
      >
        {isAdminUser ? (
          <MenuItem
            component={<Link to={route.USERS} />}
            icon={<FaUsers />}
            active={activePath === route.USERS}
          >
            Users
          </MenuItem>
        ) : null}
        {isAdminUser ? (
          <SidebarNavGroup
            label="Archive"
            icon={<FaArchive />}
            pathPrefix="/archive"
            activePath={activePath}
            primary={primary}
            text={text}
            items={[
              { to: route.ARCHIVE_RECORD, label: "Archive record" },
              { to: route.ARCHIVE_LISTING, label: "Archive listing" },
            ]}
          />
        ) : null}
        <SidebarNavGroup
          label="Settings"
          icon={<FaWarehouse />}
          pathPrefix="/settings"
          activePath={activePath}
          primary={primary}
          text={text}
          items={[
            { to: route.SETTINGS, label: "Database" },
            ...(isAdminUser
              ? [
                  {
                    to: route.SETTINGS_ADDONS_PRICING,
                    label: "Adons Pricing",
                  },
                  {
                    to: route.SETTINGS_FIXED_MONTHLY_EXPENSES,
                    label: "Fixed monthly expenses",
                  },
                ]
              : []),
            {
              to: route.SETTINGS_NOTIFICATION_MESSAGES,
              label: "Notification messages",
            },
            ...(isAdminUser
              ? [
                  {
                    to: route.SETTINGS_ACTIVITY_LOG,
                    label: "Activity log",
                  },
                  {
                    to: route.SETTINGS_DELETED_TRANSACTIONS,
                    label: "Deleted transactions",
                  },
                  {
                    to: route.SETTINGS_MERGE_CUSTOMER_TRANSACTIONS,
                    label: "Merge customer transactions",
                  },
                ]
              : []),
          ]}
        />
      </Menu>
    </Sidebar>
  );
}
