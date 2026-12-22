// client/src/pages/admin/DashboardPage.jsx
import { useCallback, useEffect, useState } from 'react';
import DashboardKpis from '../../components/DashboardKpis';
import { loadImsConfig } from '../../config/apphiveSecret';

export default function DashboardPage() {
  const [config] = useState(() => loadImsConfig());
  const [metrics, setMetrics] = useState(undefined);
  const [isSyncing, setIsSyncing] = useState(false);

  const fetchMetrics = useCallback(async () => {
    setIsSyncing(true);
    try {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const res = await fetch(`${apiBase}/api/dashboard/summary?role=admin`);
      if (res.ok) {
        const data = await res.json();
        setMetrics(data);
      }
    } catch {
      // Keep default local snapshot when offline/LAN API is not started yet
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  return (
    <DashboardKpis
      role="admin"
      config={config}
      metrics={metrics}
      onRefresh={fetchMetrics}
      isSyncing={isSyncing}
    />
  );
}