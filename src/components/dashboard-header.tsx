import React from 'react';
import { Briefcase, Database, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { DashboardStatsResult } from '@/lib/db/jobs-query';

interface DashboardHeaderProps {
  sourcesHealth: DashboardStatsResult['sourcesHealth'];
  totalActiveJobs: number;
}

export function DashboardHeader({ sourcesHealth, totalActiveJobs }: DashboardHeaderProps) {
  return (
    <header className="header">
      <div className="brand-section">
        <div className="logo-icon" aria-hidden="true">
          <Briefcase size={22} />
        </div>
        <div>
          <h1 className="brand-title">JobPilot AI</h1>
          <div className="brand-tagline">
            Review-First Live Job Discovery Cockpit & Persistence Engine
          </div>
        </div>
      </div>

      <div className="status-badge-group">
        <div className="pill-badge active-indicator" title="Connected directly to serverless PostgreSQL">
          <Database size={13} />
          <span>Neon Connected</span>
          <span className="pulsing-dot" />
        </div>

        <div className="pill-badge neutral" title="Total active vacancies persisted in Neon">
          <ShieldCheck size={13} />
          <span>{totalActiveJobs} Active Listings</span>
        </div>

        {sourcesHealth.map((source) => (
          <div
            key={source.id}
            className={`pill-badge ${source.errorCount === 0 ? 'active-indicator' : 'warning-indicator'}`}
            title={`Source: ${source.name} | Last Polled: ${
              source.lastPolledAt ? new Date(source.lastPolledAt).toLocaleTimeString() : 'Pending'
            } | Errors: ${source.errorCount}`}
          >
            {source.errorCount === 0 ? (
              <CheckCircle2 size={12} />
            ) : (
              <AlertTriangle size={12} />
            )}
            <span>{source.name}</span>
          </div>
        ))}
      </div>
    </header>
  );
}
