'use client';

import React from 'react';
import {
  Briefcase,
  Database,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  User,
  ListOrdered,
} from 'lucide-react';
import type { DashboardStatsResult } from '@/lib/db/jobs-query';

interface DashboardHeaderProps {
  sourcesHealth: DashboardStatsResult['sourcesHealth'];
  totalActiveJobs: number;
  trackedApplicationsCount?: number;
  onOpenProfile?: () => void;
  onOpenApplications?: () => void;
}

export function DashboardHeader({
  sourcesHealth,
  totalActiveJobs,
  trackedApplicationsCount = 0,
  onOpenProfile,
  onOpenApplications,
}: DashboardHeaderProps) {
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
        {/* Phase 4 & 5 Cockpit Navigation Buttons */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="pill-badge"
          style={{
            background: 'rgba(56, 189, 248, 0.12)',
            color: 'var(--accent-cyan)',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            cursor: 'pointer',
            fontWeight: 600,
          }}
          title="Open candidate profile and skills configurator"
        >
          <User size={13} />
          <span>Candidate Profile</span>
        </button>

        <button
          type="button"
          onClick={onOpenApplications}
          className="pill-badge"
          style={{
            background: 'rgba(129, 140, 248, 0.12)',
            color: 'var(--accent-violet)',
            border: '1px solid rgba(129, 140, 248, 0.35)',
            cursor: 'pointer',
            fontWeight: 600,
          }}
          title="Open human-in-the-loop applications tracker"
        >
          <ListOrdered size={13} />
          <span>My Applications ({trackedApplicationsCount})</span>
        </button>

        {/* Database & Health Telemetry */}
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
