'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Briefcase,
  Database,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  User,
  ListOrdered,
  RefreshCw,
  Clock,
  X,
  Sparkles,
} from 'lucide-react';
import type { DashboardStatsResult } from '@/lib/db/jobs-query';
import { triggerManualSyncAction, type ManualSyncResponse } from '@/app/actions/sync';

interface DashboardHeaderProps {
  sourcesHealth: DashboardStatsResult['sourcesHealth'];
  totalActiveJobs: number;
  trackedApplicationsCount?: number;
  activeTab?: 'discovery' | 'cockpit';
  onTabChange?: (tab: 'discovery' | 'cockpit') => void;
  onOpenProfile?: () => void;
  onOpenApplications?: () => void;
}

function formatRelativeTime(date: Date): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  return date.toLocaleDateString();
}

export function DashboardHeader({
  sourcesHealth,
  totalActiveJobs,
  trackedApplicationsCount = 0,
  activeTab = 'discovery',
  onTabChange,
  onOpenProfile,
  onOpenApplications: _onOpenApplications,
}: DashboardHeaderProps) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResponse, setSyncResponse] = useState<ManualSyncResponse | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState<number | null>(null);

  // Determine latest successful sync timestamp across all sources
  const latestSuccessAt = useMemo(() => {
    let latest: Date | null = null;
    for (const source of sourcesHealth) {
      if (source.lastSuccessAt) {
        const d = new Date(source.lastSuccessAt);
        if (!latest || d.getTime() > latest.getTime()) {
          latest = d;
        }
      }
    }
    return latest;
  }, [sourcesHealth]);

  // Handle active countdown timer when cooldown is triggered
  useEffect(() => {
    if (cooldownSeconds === null || cooldownSeconds <= 0) return;
    const interval = setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev === null || prev <= 1) return null;
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownSeconds]);

  const handleManualRefresh = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setShowFeedback(true);
    setSyncResponse(null);

    try {
      const res = await triggerManualSyncAction();
      setSyncResponse(res);
      if (res.rateLimited && res.cooldownRemainingSeconds) {
        setCooldownSeconds(res.cooldownRemainingSeconds);
      }
    } catch (err) {
      setSyncResponse({
        success: false,
        error: err instanceof Error ? err.message : 'An unexpected error occurred during refresh.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <header className="header" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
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
          {/* View Switcher: Job Discovery Feed vs Application Cockpit */}
          <div className="view-nav-switcher">
            <button
              type="button"
              className={`view-nav-btn ${activeTab === 'discovery' ? 'active' : ''}`}
              onClick={() => onTabChange?.('discovery')}
            >
              <Briefcase size={13} />
              <span>Job Discovery</span>
            </button>
            <button
              type="button"
              className={`view-nav-btn ${activeTab === 'cockpit' ? 'active' : ''}`}
              onClick={() => onTabChange?.('cockpit')}
            >
              <ListOrdered size={13} />
              <span>Application Cockpit ({trackedApplicationsCount})</span>
            </button>
          </div>

          {/* Candidate Profile Button */}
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

          {/* Protected Manual Refresh Button */}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isSyncing || Boolean(cooldownSeconds && cooldownSeconds > 0)}
            className="pill-badge"
            style={{
              background: isSyncing
                ? 'rgba(56, 189, 248, 0.2)'
                : cooldownSeconds
                ? 'rgba(255, 255, 255, 0.04)'
                : 'linear-gradient(135deg, rgba(56, 189, 248, 0.18), rgba(59, 130, 246, 0.12))',
              color: cooldownSeconds ? 'var(--text-muted)' : 'var(--accent-cyan)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              cursor: isSyncing || cooldownSeconds ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              transition: 'all 0.2s ease',
            }}
            title={
              cooldownSeconds
                ? `Refresh cooldown active (${cooldownSeconds}s remaining)`
                : 'Fetch latest job postings from RemoteOK, Arbeitnow, and Jobicy'
            }
          >
            <RefreshCw size={13} className={isSyncing ? 'spin-animation' : ''} />
            <span>
              {isSyncing
                ? 'Refreshing Feeds...'
                : cooldownSeconds
                ? `Wait ${cooldownSeconds}s`
                : 'Refresh Jobs'}
            </span>
          </button>

          {/* Database & Active Listings */}
          <div className="pill-badge active-indicator" title="Connected directly to serverless PostgreSQL">
            <Database size={13} />
            <span>Neon Connected</span>
            <span className="pulsing-dot" />
          </div>

          <div className="pill-badge neutral" title="Total active vacancies persisted in Neon">
            <ShieldCheck size={13} />
            <span>{totalActiveJobs} Active Listings</span>
          </div>

          {/* Last verified sync indicator */}
          {latestSuccessAt && (
            <div
              className="pill-badge neutral"
              title={`Last verified successful sync: ${latestSuccessAt.toLocaleString()}`}
            >
              <Clock size={12} />
              <span>Synced {formatRelativeTime(latestSuccessAt)}</span>
            </div>
          )}

          {/* Source health status pills */}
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
      </div>

      {/* Manual Refresh Feedback Banner */}
      {showFeedback && (
        <div
          className={`refresh-feedback-banner ${
            isSyncing
              ? 'loading'
              : syncResponse?.success
              ? 'success'
              : syncResponse?.rateLimited
              ? 'warning'
              : 'error'
          }`}
        >
          <div className="refresh-banner-header">
            <div className="refresh-banner-title">
              {isSyncing ? (
                <>
                  <RefreshCw size={15} className="spin-animation" style={{ color: 'var(--accent-cyan)' }} />
                  <span style={{ color: 'var(--accent-cyan)' }}>
                    Synchronizing job feeds... Polling RemoteOK, Arbeitnow, and Jobicy.
                  </span>
                </>
              ) : syncResponse?.success ? (
                <>
                  <Sparkles size={15} style={{ color: 'var(--accent-emerald)' }} />
                  <span style={{ color: '#34d399' }}>
                    Fresh job update completed in {((syncResponse.stats?.durationMs ?? 0) / 1000).toFixed(1)}s
                  </span>
                </>
              ) : syncResponse?.rateLimited ? (
                <>
                  <Clock size={15} style={{ color: 'var(--accent-amber)' }} />
                  <span style={{ color: '#fbbf24' }}>
                    {syncResponse.error}
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle size={15} style={{ color: 'var(--accent-rose)' }} />
                  <span style={{ color: '#fb7185' }}>
                    {syncResponse?.error ?? 'Synchronization failed.'}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              className="refresh-banner-close"
              onClick={() => setShowFeedback(false)}
              title="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>

          {/* Detailed metrics & breakdown upon sync success */}
          {syncResponse?.success && syncResponse.stats && (
            <>
              <div className="refresh-stat-pills">
                <span
                  style={{
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34d399',
                    padding: '3px 9px',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: 600,
                  }}
                >
                  +{syncResponse.stats.insertedCount} New Listings
                </span>
                <span
                  style={{
                    background: 'rgba(56, 189, 248, 0.12)',
                    color: '#38bdf8',
                    padding: '3px 9px',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  {syncResponse.stats.updatedCount} Updated
                </span>
                <span
                  style={{
                    background: 'rgba(255, 255, 255, 0.06)',
                    color: 'var(--text-secondary)',
                    padding: '3px 9px',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  {syncResponse.stats.unchangedCount} Unchanged
                </span>
                {syncResponse.stats.duplicateDroppedCount > 0 && (
                  <span
                    style={{
                      background: 'rgba(245, 158, 11, 0.12)',
                      color: '#fbbf24',
                      padding: '3px 9px',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    {syncResponse.stats.duplicateDroppedCount} Duplicates Filtered
                  </span>
                )}
                {syncResponse.stats.closedCount > 0 && (
                  <span
                    style={{
                      background: 'rgba(244, 63, 94, 0.12)',
                      color: '#fb7185',
                      padding: '3px 9px',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    {syncResponse.stats.closedCount} Stale Closed
                  </span>
                )}
              </div>

              {/* Per-source results */}
              <div className="refresh-source-grid">
                {syncResponse.stats.sourceHealth.map((src) => (
                  <div
                    key={src.sourceSlug}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      background: 'rgba(255, 255, 255, 0.04)',
                      padding: '3px 8px',
                      borderRadius: 'var(--radius-sm)',
                      color: src.isSuccess ? 'var(--text-secondary)' : '#fb7185',
                    }}
                  >
                    {src.isSuccess ? (
                      <CheckCircle2 size={11} style={{ color: '#34d399' }} />
                    ) : (
                      <AlertTriangle size={11} style={{ color: '#fb7185' }} />
                    )}
                    <span style={{ fontWeight: 600 }}>{src.name}:</span>
                    <span>{src.validParsed} parsed</span>
                    {src.errorCount > 0 && (
                      <span style={{ color: '#fb7185' }}>({src.errorCount} errors)</span>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </header>
  );
}
