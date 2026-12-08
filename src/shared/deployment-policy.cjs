'use strict';

function parseClock(value) {
  const match = String(value || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) throw new Error('Maintenance window times must use HH:mm.');
  return Number(match[1]) * 60 + Number(match[2]);
}

function normalizeMaintenanceWindows(windows) {
  return (Array.isArray(windows) ? windows : []).slice(0, 20).map((window) => ({
    days: [...new Set((Array.isArray(window?.days) ? window.days : []).map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))],
    start: String(window?.start || '00:00'),
    end: String(window?.end || '23:59')
  })).map((window) => ({ ...window, startMinutes: parseClock(window.start), endMinutes: parseClock(window.end) }));
}

function isInsideWindow(window, date) {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (window.startMinutes <= window.endMinutes) return window.days.includes(date.getDay()) && minutes >= window.startMinutes && minutes <= window.endMinutes;
  if (minutes >= window.startMinutes) return window.days.includes(date.getDay());
  const previousDay = (date.getDay() + 6) % 7;
  return minutes <= window.endMinutes && window.days.includes(previousDay);
}

function evaluateDeploymentPolicy(profile, { now = new Date(), override = false, reason = '', note = '' } = {}) {
  const cleanReason = String(reason || '').trim();
  const cleanNote = String(note || '').trim();
  const policy = profile?.deploymentPolicy || {};
  const windows = normalizeMaintenanceWindows(policy.maintenanceWindows);
  const violations = [];
  if (policy.frozen) violations.push(policy.freezeReason ? `Deployment frozen: ${policy.freezeReason}` : 'Deployment is frozen.');
  if (windows.length && !windows.some((window) => isInsideWindow(window, now))) violations.push('Current time is outside the configured maintenance windows.');
  if (policy.requireNote && !cleanNote) violations.push('A release note is required for this environment.');
  if (violations.length && override && !cleanReason) throw new Error('An override reason is required to bypass deployment policy.');
  if (violations.length && !override) {
    const error = new Error(violations.join(' '));
    error.code = 'DEPLOYMENT_POLICY_BLOCKED';
    error.recoverable = true;
    throw error;
  }
  return { allowed: true, overridden: violations.length > 0, violations, reason: cleanReason, note: cleanNote };
}

module.exports = { parseClock, normalizeMaintenanceWindows, isInsideWindow, evaluateDeploymentPolicy };
