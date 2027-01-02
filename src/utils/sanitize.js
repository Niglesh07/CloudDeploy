"use strict";

const SECRET_PATTERNS = [
    /(AKIA|ASIA)[0-9A-Z]{16}/g,
    /(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}/g,
    /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi,
    /((?:password|passwd|secret|token|api[_-]?key|access[_-]?key)\s*[:=]\s*["']?)[^\s"',;]+/gi,
    /(-----BEGIN [A-Z ]+PRIVATE KEY-----)[\s\S]*?(-----END [A-Z ]+PRIVATE KEY-----)/g
];

/**
 * Redact potential secrets/tokens/keys from strings before logging or exposing.
 */
function redactSecrets(input) {
    if (typeof input !== "string") return input;
    let output = input;
    output = output.replace(SECRET_PATTERNS[0], "[REDACTED_AWS_KEY]");
    output = output.replace(SECRET_PATTERNS[1], "[REDACTED_GH_TOKEN]");
    output = output.replace(SECRET_PATTERNS[2], "$1[REDACTED_TOKEN]");
    output = output.replace(SECRET_PATTERNS[3], "$1[REDACTED]");
    output = output.replace(SECRET_PATTERNS[4], "$1\n[REDACTED_KEY_MATERIAL]\n$2");
    return output;
}

/**
 * Trim and bound a plain-text string (frontend must also render safely with textContent).
 */
function cleanString(value, maxLength = 500) {
    if (typeof value !== "string") return "";
    // Remove control characters except tab/newline
    const stripped = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
    return stripped.trim().slice(0, maxLength);
}

/**
 * Validate safe identifiers (UUIDs, container IDs, alphanumeric slugs).
 */
function isSafeId(value) {
    if (typeof value !== "string") return false;
    return /^[a-zA-Z0-9._-]{1,128}$/.test(value);
}

/**
 * Validate ISO date string (YYYY-MM-DD or full ISO-8601).
 */
function isValidDateString(value) {
    if (value === null || value === "") return true;
    if (typeof value !== "string") return false;
    if (!/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/.test(value)) return false;
    const d = new Date(value);
    return !Number.isNaN(d.getTime());
}

/**
 * Safely parse CSV download cells to prevent spreadsheet formula injection.
 */
function escapeCsvCell(value) {
    const s = String(value ?? "");
    const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    return `"${safe.replace(/"/g, '""')}"`;
}

module.exports = {
    redactSecrets,
    cleanString,
    isSafeId,
    isValidDateString,
    escapeCsvCell
};
