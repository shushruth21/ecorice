# Security Policy

## Supported Versions

**EcoRise** (formerly _Canopy Keepers_) is currently in active development. Security fixes are applied to the active release branch and deployed after verification.

| Version / Branch | Supported |
| :--------------- | :-------- |
| `main`           | Yes       |
| Older forks      | No        |

---

## Architecture & Privacy Posture

- **Client-Side Only**: EcoRise is a static browser application with no backend API, no authentication server, no user database, and no third-party analytics trackers.
- **No Personal Data Collection**: No names, emails, location data, or telemetry are transmitted off the user's device. Save state stays strictly in local browser storage (`localStorage`).
- **Offline Content Validation**: All static content and save payloads are validated with strict Zod schemas.

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Instead, report potential vulnerabilities privately using **GitHub Private Vulnerability Reporting**:

1. Navigate to the repository's **Security** tab on GitHub (`https://github.com/shushruth21/canopy-keepers/security`).
2. Select **Advisories** → **Report a vulnerability**.
3. If Private Vulnerability Reporting is temporarily unavailable, contact the repository maintainer (`@shushruth21`) privately through GitHub before disclosing any technical details publicly.

---

## What to Include in a Report

To help us investigate quickly, please include:

- A clear description of the vulnerability and its potential impact (e.g., XSS, dependency vulnerability, build/CI supply-chain risk, or unsafe save deserialization).
- Step-by-step instructions to reproduce the issue (or a minimal proof-of-concept).
- The affected file path(s), browser/OS version, or commit SHA.
- Any suggested fix or mitigation, if known.

---

## Expected Handling Process

1. **Acknowledgement**: Maintainers aim to acknowledge receipt of your private report within **72 hours**.
2. **Assessment**: We will reproduce, triage, and evaluate severity and scope.
3. **Remediation**: Confirmed issues will be patched on a private branch/advisory, verified with automated tests, and merged to `main`.
4. **Disclosure**: Once a fix is deployed, we will coordinate responsible public disclosure and credit the reporter (if desired).
