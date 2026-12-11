import { useState } from 'react'

export default function SummaryCard({
  title,
  value,
  subtitle,
  icon: Icon,
  gradient = 'linear-gradient(135deg, #831434 0%, #6B0F2A 50%, #4A091B 100%)',
  bgSoft = 'rgba(107, 15, 42, 0.08)',
  iconColor = '#6B0F2A',
  badge,
  badgeColor = '#6B0F2A',
  badgeBg = 'rgba(107, 15, 42, 0.09)',
  loading = false,
  delay = 0,
}) {
  const [isHovered, setIsHovered] = useState(false)

  return (
    <div
      style={{
        ...styles.card,
        transform: isHovered ? 'translateY(-5px) scale(1.015)' : 'translateY(0) scale(1)',
        boxShadow: isHovered
          ? '0 14px 32px -6px rgba(107, 15, 42, 0.22), 0 4px 12px rgba(74, 9, 27, 0.10)'
          : '0 6px 20px -4px rgba(74, 9, 27, 0.08), 0 1px 4px rgba(107, 15, 42, 0.05)',
        borderColor: isHovered ? 'rgba(107, 15, 42, 0.45)' : 'rgba(107, 15, 42, 0.16)',
        animationDelay: `${delay}ms`,
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div style={styles.topRow}>
        <div style={styles.titleWrapper}>
          <span style={styles.title}>{title}</span>
          {badge && (
            <span
              style={{
                ...styles.badge,
                color: badgeColor,
                backgroundColor: badgeBg,
                borderColor: badgeColor,
              }}
            >
              {badge}
            </span>
          )}
        </div>
        <div
          style={{
            ...styles.iconContainer,
            background: isHovered ? gradient : bgSoft,
            boxShadow: isHovered
              ? '0 6px 16px rgba(107, 15, 42, 0.30)'
              : '0 2px 8px rgba(107, 15, 42, 0.10)',
            transform: isHovered ? 'scale(1.08) rotate(4deg)' : 'scale(1)',
          }}
        >
          {Icon && (
            <Icon
              size={22}
              color={isHovered ? '#FAF7F2' : iconColor}
              style={{ transition: 'all 0.25s ease' }}
            />
          )}
        </div>
      </div>

      <div style={styles.valueRow}>
        {loading ? (
          <div style={styles.skeleton} />
        ) : (
          <div style={styles.value}>{value}</div>
        )}
      </div>

      {subtitle && (
        <div style={styles.footerRow}>
          <span style={styles.subtitle}>{subtitle}</span>
        </div>
      )}
    </div>
  )
}

const styles = {
  card: {
    backgroundColor: '#FFFFFF',
    backgroundImage: 'radial-gradient(circle at 100% 0%, rgba(107, 15, 42, 0.05) 0%, transparent 60%)',
    borderRadius: '18px',
    padding: '24px 22px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    boxShadow: '0 6px 20px -4px rgba(74, 9, 27, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.8)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '14px',
    position: 'relative',
    overflow: 'hidden',
    transition: 'all 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
    animation: 'cardEntrance 0.5s ease-out backwards',
  },
  topRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleWrapper: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
  },
  title: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#4A353D',
    textTransform: 'uppercase',
    letterSpacing: '0.9px',
  },
  badge: {
    fontSize: '10px',
    fontWeight: '800',
    padding: '2px 8px',
    borderRadius: '9999px',
    lineHeight: '1.2',
    border: '1px solid',
  },
  iconContainer: {
    width: '46px',
    height: '46px',
    borderRadius: '13px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    border: '1px solid rgba(107, 15, 42, 0.24)',
    transition: 'all 0.25s ease',
  },
  valueRow: {
    margin: '4px 0 0 0',
  },
  value: {
    fontSize: '30px',
    fontWeight: '900',
    color: '#231419',
    letterSpacing: '-0.8px',
    lineHeight: '1.1',
    textShadow: 'none',
  },
  footerRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    borderTop: '1px solid rgba(107, 15, 42, 0.10)',
    paddingTop: '10px',
  },
  subtitle: {
    fontSize: '12px',
    color: '#6E5860',
    fontWeight: '500',
  },
  skeleton: {
    width: '90px',
    height: '34px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    borderRadius: '8px',
    animation: 'pulse 1.5s infinite',
  },
}
