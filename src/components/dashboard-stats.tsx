import React from 'react';
import { Layers, Globe, Clock, CheckCircle2 } from 'lucide-react';
import type { DashboardStatsResult } from '@/lib/db/jobs-query';

interface DashboardStatsProps {
  stats: DashboardStatsResult;
}

export function DashboardStats({ stats }: DashboardStatsProps) {
  const confirmedCount = stats.byEligibility.find((e) => e.status === 'confirmed')?.count ?? 0;
  const likelyCount = stats.byEligibility.find((e) => e.status === 'likely')?.count ?? 0;
  const eligibleTotal = confirmedCount + likelyCount;

  return (
    <section className="stat-grid" aria-label="Database Summary Metrics">
      {/* 1. Total Active Listings */}
      <div className="stat-card">
        <div className="stat-header">
          <span className="stat-label">Total Active Listings</span>
          <Layers size={18} color="var(--accent-cyan)" />
        </div>
        <div className="stat-value">{stats.totalActiveJobs.toLocaleString()}</div>
        <div className="stat-subtext">
          {stats.bySource.map((s) => `${s.name}: ${s.count}`).join(' • ')}
        </div>
      </div>

      {/* 2. Pakistan Confirmed & Likely Remote */}
      <div className="stat-card">
        <div className="stat-header">
          <span className="stat-label">Eligible / Likely Remote</span>
          <Globe size={18} color="var(--accent-emerald)" />
        </div>
        <div className="stat-value">{eligibleTotal.toLocaleString()}</div>
        <div className="stat-subtext">
          Confirmed: {confirmedCount} • Likely global: {likelyCount}
        </div>
      </div>

      {/* 3. Discovered in Last 24 Hours */}
      <div className="stat-card">
        <div className="stat-header">
          <span className="stat-label">Discovered Recently (24h)</span>
          <Clock size={18} color="var(--accent-blue)" />
        </div>
        <div className="stat-value">{stats.recentDiscoveredCount.toLocaleString()}</div>
        <div className="stat-subtext">
          Fresh vacancies streamed into Neon database
        </div>
      </div>

      {/* 4. Active Feed Providers */}
      <div className="stat-card">
        <div className="stat-header">
          <span className="stat-label">Approved Feed Sources</span>
          <CheckCircle2 size={18} color="var(--accent-violet)" />
        </div>
        <div className="stat-value">{stats.sourcesHealth.length}</div>
        <div className="stat-subtext">
          RemoteOK • Arbeitnow • Jobicy
        </div>
      </div>
    </section>
  );
}
