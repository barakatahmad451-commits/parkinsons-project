// Prediction Results Page Component
import React from 'react';
import { Download, FileText, ArrowRight } from 'lucide-react';

export const PredictionResults = ({ prediction, isDarkMode, onDownload, onViewReport, onNewAnalysis }) => {
  const textPrimary = isDarkMode ? 'white' : '#0f1729';
  const textSecondary = isDarkMode ? '#93c5fd' : '#475569';
  const cardBg = isDarkMode ? 'rgba(30, 58, 138, 0.5)' : 'rgba(255, 255, 255, 0.8)';
  const cardBorder = isDarkMode ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid rgba(59, 130, 246, 0.2)';

  const lowPct = Math.round(prediction.threshold.low * 100);
  const highPct = Math.round(prediction.threshold.high * 100);
  const scorePct = Math.min(100, Math.max(0, prediction.scorePercent));
  const recordings = prediction.recordings || [];
  const failed = prediction.errors || [];

  const zoneText =
    prediction.status === 'Likely PD'
      ? `Above ${highPct}%`
      : prediction.status === 'Likely Healthy'
      ? `Below ${lowPct}%`
      : `${lowPct}% - ${highPct}%`;

  const cleanName = (name) => name.replace(/\.[^.]+$/, '');

  const actionButton = (bg, hover) => ({
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      padding: '12px 20px',
      backgroundColor: bg,
      color: 'white',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '14px',
      fontWeight: '600',
      transition: 'all 0.3s ease',
    },
    onMouseEnter: (e) => (e.currentTarget.style.backgroundColor = hover),
    onMouseLeave: (e) => (e.currentTarget.style.backgroundColor = bg),
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Main Result Card */}
      <div style={{
        backgroundColor: cardBg,
        borderRadius: '12px',
        padding: '32px 24px',
        border: `2px solid ${prediction.statusColor}`,
        textAlign: 'center',
      }}>
        <div style={{
          width: '110px',
          height: '110px',
          borderRadius: '50%',
          backgroundColor: `${prediction.statusColor}1a`,
          margin: '0 auto 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <div style={{ fontSize: '36px', fontWeight: '700', color: prediction.statusColor }}>
            {prediction.scorePercent}%
          </div>
        </div>

        <h1 style={{
          fontSize: '36px',
          fontWeight: '700',
          color: prediction.statusColor,
          margin: '0 0 12px 0',
        }}>
          {prediction.status}
        </h1>

        <p style={{ fontSize: '18px', color: textSecondary, margin: '0 0 24px 0' }}>
          {prediction.recommendation}
        </p>

        {/* Key Metrics */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '20px',
          marginTop: '32px',
          paddingTop: '32px',
          borderTop: '1px solid rgba(59, 130, 246, 0.2)',
        }}>
          <div>
            <p style={{ color: textSecondary, fontSize: '12px', margin: '0 0 6px 0' }}>
              PD-LIKELIHOOD SCORE
            </p>
            <p style={{ fontSize: '20px', fontWeight: '700', color: textPrimary, margin: 0 }}>
              {prediction.scorePercent}%
            </p>
          </div>
          <div>
            <p style={{ color: textSecondary, fontSize: '12px', margin: '0 0 6px 0' }}>
              RECORDINGS ANALYSED
            </p>
            <p style={{ fontSize: '20px', fontWeight: '700', color: textPrimary, margin: 0 }}>
              {recordings.length}
            </p>
          </div>
          <div>
            <p style={{ color: textSecondary, fontSize: '12px', margin: '0 0 6px 0' }}>
              RESULT ZONE
            </p>
            <p style={{ fontSize: '20px', fontWeight: '700', color: prediction.statusColor, margin: 0 }}>
              {zoneText}
            </p>
          </div>
        </div>
      </div>

      {/* Score Guide */}
      <div style={{ backgroundColor: cardBg, borderRadius: '12px', padding: '24px', border: cardBorder }}>
        <h2 style={{ fontSize: '18px', fontWeight: '700', color: textPrimary, margin: '0 0 20px 0' }}>
          Where Your Score Falls
        </h2>

        <div style={{ position: 'relative', height: '16px', borderRadius: '8px', overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: `${lowPct}%`, backgroundColor: '#10b981' }} />
          <div style={{ width: `${highPct - lowPct}%`, backgroundColor: '#f59e0b' }} />
          <div style={{ width: `${100 - highPct}%`, backgroundColor: '#ef4444' }} />
        </div>
        <div style={{ position: 'relative', height: '14px' }}>
          <div style={{
            position: 'absolute',
            left: `${scorePct}%`,
            top: '2px',
            transform: 'translateX(-50%)',
            width: 0,
            height: 0,
            borderLeft: '7px solid transparent',
            borderRight: '7px solid transparent',
            borderBottom: `10px solid ${textPrimary}`,
          }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', fontSize: '12px', color: textSecondary }}>
          <span>0% Likely Healthy</span>
          <span>Inconclusive</span>
          <span>Likely PD 100%</span>
        </div>
        <p style={{ fontSize: '12px', color: textSecondary, margin: '16px 0 0 0' }}>
          The score is a model output, not a probability. It is the average of all recordings.
        </p>
      </div>

      {/* Per recording scores */}
      <div style={{ backgroundColor: cardBg, borderRadius: '12px', padding: '24px', border: cardBorder }}>
        <h2 style={{ fontSize: '18px', fontWeight: '700', color: textPrimary, margin: '0 0 20px 0' }}>
          Score Per Recording
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          {recordings.map((rec, idx) => (
            <div
              key={idx}
              style={{
                padding: '16px',
                backgroundColor: isDarkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(59, 130, 246, 0.05)',
                borderRadius: '8px',
                borderLeft: '4px solid #3b82f6',
              }}
            >
              <p style={{ fontSize: '12px', color: textSecondary, margin: '0 0 4px 0', wordBreak: 'break-word' }}>
                {cleanName(rec.name)}
              </p>
              <p style={{ fontSize: '16px', fontWeight: '700', color: textPrimary, margin: 0 }}>
                {Math.round(rec.score * 100)}%
              </p>
            </div>
          ))}
        </div>

        {failed.length > 0 && (
          <p style={{ fontSize: '13px', color: '#b45309', margin: '16px 0 0 0' }}>
            {failed.length} recording(s) could not be analysed: {failed.map((f) => `${cleanName(f.name)} (${f.error})`).join(', ')}
          </p>
        )}
      </div>

      {/* Disclaimer */}
      <div style={{
        backgroundColor: isDarkMode ? 'rgba(245, 158, 11, 0.12)' : '#fef3c7',
        borderRadius: '12px',
        padding: '16px 20px',
        border: '1px solid rgba(245, 158, 11, 0.4)',
        color: isDarkMode ? '#fcd34d' : '#92400e',
        fontSize: '14px',
        fontWeight: '500',
      }}>
        {prediction.disclaimer}
      </div>

      {/* Action Buttons */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '12px',
      }}>
        <button onClick={onDownload} {...actionButton('#3b82f6', '#2563eb')}>
          <Download size={18} />
          Download Report
        </button>

        <button onClick={onViewReport} {...actionButton('#10b981', '#059669')}>
          <FileText size={18} />
          View Full Report
        </button>

        <button onClick={onNewAnalysis} {...actionButton('#6b7280', '#4b5563')}>
          <ArrowRight size={18} />
          New Analysis
        </button>
      </div>
    </div>
  );
};
