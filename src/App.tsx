import React from 'react';
import { ShopStoreProvider, useShopStore } from './context/ShopStoreContext';
import { AppLayout } from './components/layout/AppLayout';
import { AiAssistantDrawer } from './components/ai/AiAssistantDrawer';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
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
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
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
  return (
    <ErrorBoundary>
      <ShopStoreProvider>
        <PageRouter />
      </ShopStoreProvider>
    </ErrorBoundary>
  );
}
