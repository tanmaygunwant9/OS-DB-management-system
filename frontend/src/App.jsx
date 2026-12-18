import React, { useState } from 'react';
import { SimulationProvider } from './context/SimulationContext';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import ProcessManagementPage from './pages/ProcessManagementPage';
import CpuSchedulingPage from './pages/CpuSchedulingPage';
import MemoryManagementPage from './pages/MemoryManagementPage';
import TransactionManagementPage from './pages/TransactionManagementPage';
import LockManagementPage from './pages/LockManagementPage';
import ConcurrencyControlPage from './pages/ConcurrencyControlPage';
import DeadlockDetectionPage from './pages/DeadlockDetectionPage';
import ReportsAnalyticsPage from './pages/ReportsAnalyticsPage';
import DatabaseRecordsPage from './pages/DatabaseRecordsPage';
import SettingsPage from './pages/SettingsPage';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected UI error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-lg w-full bg-white border border-rose-200 rounded-xl p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-rose-700">UI Render Error</h2>
            <p className="text-xs text-slate-600 font-mono">{this.state.errorMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-navy-800 text-white text-xs font-semibold"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App({user}) {
  const [activePage, setActivePage] = useState('dashboard');

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActivePage} />;
      case 'processes':
        return <ProcessManagementPage />;
      case 'cpu':
        return <CpuSchedulingPage />;
      case 'memory':
        return <MemoryManagementPage />;
      case 'transactions':
        return <TransactionManagementPage />;
      case 'locks':
        return <LockManagementPage />;
      case 'concurrency':
        return <ConcurrencyControlPage />;
      case 'deadlocks':
        return <DeadlockDetectionPage />;
      case 'reports':
        return <ReportsAnalyticsPage />;
      case 'records':
        return <DatabaseRecordsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setActivePage} />;
    }
  };

  return (
    <ErrorBoundary>
      <SimulationProvider user={user}>
        <Layout activePage={activePage} onNavigate={setActivePage}>
          {renderPage()}
        </Layout>
      </SimulationProvider>
    </ErrorBoundary>
  );
}

