import type {ReactNode} from "react";
import {formatPercent,normalizePercent} from "../percent";

export interface PlaybackStatusBarProps {
  status: "idle" | "running" | "paused" | "error" | "readonly";
  statusLabel: string;
  title: string;
  badge?: string;
  sentPct?: number | null;
  confirmedPct?: number | null;
  indeterminate?: boolean;
  showTrack?: boolean;
  metricText?: string;
  onOpenDetails?: () => void;
  detailsLabel?: string;
  actions?: ReactNode;
  leadingControl?: ReactNode;
  ariaLabel?: string;
  className?: string;
}

export function PlaybackStatusBar({
  status,
  statusLabel,
  title,
  badge,
  sentPct = null,
  confirmedPct = null,
  indeterminate = false,
  showTrack = true,
  metricText,
  onOpenDetails,
  detailsLabel = "详情",
  actions,
  leadingControl,
  ariaLabel = "当前播放状态",
  className = ""
}: PlaybackStatusBarProps) {
  const sent = normalizePercent(sentPct);
  const confirmed = normalizePercent(confirmedPct);
  const displayPct = confirmed ?? sent;
  const dotClass = status === "running"
    ? " is-running"
    : status === "paused"
      ? " is-paused"
      : status === "error"
        ? " is-error"
        : status === "readonly"
          ? " is-readonly"
          : "";
  const resolvedMetric = metricText ?? (displayPct !== null ? formatPercent(displayPct) : "");
  const trackAriaLabel = `${title || statusLabel} ${displayPct !== null ? formatPercent(displayPct) : "进行中"}`;

  return (
    <div className={"sf-playback-bar" + (className ? " " + className : "")} data-status={status} role="group" aria-label={ariaLabel}>
      <div className="sf-playback-bar-head">
        <span className={"sf-course-runtime-dot" + dotClass} aria-hidden="true"/>
        <div className="sf-playback-bar-copy">
          <div className="sf-playback-bar-topline">
            <strong>{statusLabel}</strong>
            {badge && <span className="sf-playback-bar-badge">{badge}</span>}
          </div>
          <small title={title}>{title}</small>
        </div>
      </div>

      {leadingControl && <div className="sf-playback-bar-control">{leadingControl}</div>}

      {showTrack && (
        <div className="sf-playback-bar-track-wrap">
          <div
            className={"sf-track sf-playback-bar-track" + (indeterminate && displayPct === null ? " is-indeterminate" : "")}
            role="progressbar"
            aria-label={trackAriaLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={displayPct ?? undefined}
            aria-valuetext={displayPct !== null ? formatPercent(displayPct) : statusLabel}
          >
            {sent !== null && <div className="sf-track-sent" style={{width: sent + "%"}}/>}
            {confirmed !== null && <div className={"sf-track-confirmed" + (confirmed === 100 ? " is-done" : "")} style={{width: confirmed + "%"}}/>}
          </div>
        </div>
      )}

      <div className="sf-playback-bar-tail">
        {resolvedMetric && <span className="sf-playback-bar-metric">{resolvedMetric}</span>}
        {onOpenDetails && (
          <button type="button" className="secondary sf-playback-bar-detail-btn" onClick={onOpenDetails}>
            {detailsLabel}
          </button>
        )}
        {actions}
      </div>
    </div>
  );
}
