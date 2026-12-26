import React from 'react';
import { ShopStoreProvider, useShopStore } from './context/ShopStoreContext';
import { AppLayout } from './components/layout/AppLayout';
import { AiAssistantDrawer } from './components/ai/AiAssistantDrawer';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { BrandLogo } from './components/ui/BrandLogo';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProductsPage } from './pages/ProductsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { BrandsPage } from './pages/BrandsPage';
import { InventoryPage } from './pages/InventoryPage';
import { ImeiManagementPage } from './pages/ImeiManagementPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { PosSalesPage } from './pages/PosSalesPage';
import { CustomersPage } from './pages/CustomersPage';
import { CreditManagementPage } from './pages/CreditManagementPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { WarrantyPage } from './pages/WarrantyPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { FinancePage } from './pages/FinancePage';
import { ReportsPage } from './pages/ReportsPage';
import { CalendarPage } from './pages/CalendarPage';
import { ChatPage } from './pages/ChatPage';
import { UsersPermissionsPage } from './pages/UsersPermissionsPage';
import { SettingsPage } from './pages/SettingsPage';

const PageRouter: React.FC = () => {
  const { authReady, isAuthenticated, currentPage } = useShopStore();

  if (!authReady) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#0A162E] text-white">
        <BrandLogo
          variant="icon"
          alt="AB Mobile"
          className="h-14 w-14 rounded-2xl object-cover ring-1 ring-slate-700/80"
        />
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-600 border-t-sky-400" />
      </div>
    );
  }

  if (!isAuthenticated || currentPage === 'login') {
    return (
      <>
        <LoginPage />
        <AiAssistantDrawer />
      </>
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'products':
        return <ProductsPage />;
      case 'categories':
        return <CategoriesPage />;
      case 'brands':
        return <BrandsPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'imei':
        return <ImeiManagementPage />;
      case 'purchases':
        return <PurchasesPage />;
      case 'pos':
        return <PosSalesPage />;
      case 'customers':
        return <CustomersPage />;
      case 'credit':
        return <CreditManagementPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'warranty':
        return <WarrantyPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'finance':
        return <FinancePage />;
      case 'reports':
        return <ReportsPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'chat':
        return <ChatPage />;
      case 'users':
        return <UsersPermissionsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <>
      <AppLayout>{renderPage()}</AppLayout>
      <AiAssistantDrawer />
    </>
  );
};

export default function App() {
  React.useEffect(() => {
    (window as Window & { __abAppMounted?: boolean }).__abAppMounted = true;
  }, []);

  return (
    <ErrorBoundary>
      <ShopStoreProvider>
        <PageRouter />
      </ShopStoreProvider>
    </ErrorBoundary>
  );
}
