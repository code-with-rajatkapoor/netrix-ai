# Rollback Plan — Staging Deployment (Dark Mode Feature Flag)

## Overview

This document outlines the rollback procedure for the staging deployment of the
dark mode feature flag (`DARK_MODE_ENABLED=true`). The goal is to restore service
within **5 minutes** of detecting a critical issue.

---

## Trigger Conditions

Roll back immediately if any of the following occur after deploying to staging:

- Backend `/api/health` returns non-200 for more than 2 consecutive checks
- Frontend fails to load or returns blank screen
- Theme toggle does not persist across page reloads
- `DARK_MODE_ENABLED` flag causes unexpected UI behavior
- Error rate exceeds 5% for 5 minutes
- Kubernetes pods are in CrashLoopBackOff or ImagePullBackOff

---

## Rollback Methods

### Method 1: Kubernetes Rollback (Recommended — < 2 min)

Roll back the backend and frontend deployments to the previous revision:

```bash
# Roll back backend to previous revision
kubectl rollout undo deployment/backend -n netrix-ai-staging

# Roll back frontend to previous revision
kubectl rollout undo deployment/frontend -n netrix-ai-staging

# Verify rollback completed
kubectl rollout status deployment/backend -n netrix-ai-staging
kubectl rollout status deployment/frontend -n netrix-ai-staging
```

Verify health:
```bash
kubectl get pods -n netrix-ai-staging
curl https://backend-staging.example.com/api/health
```

### Method 2: Feature Flag Disable (Instant — < 30 sec)

If the issue is isolated to dark mode, disable the feature flag without rolling back
the entire deployment:

```bash
# Disable dark mode via ConfigMap
kubectl patch configmap netrix-ai-config -n netrix-ai-staging \
  --type merge \
  -p '{"data":{"DARK_MODE_ENABLED":"false"}}'

# Roll out the config change
kubectl rollout restart deployment/backend -n netrix-ai-staging
```

Verify:
```bash
curl https://backend-staging.example.com/api/settings/dark-mode -H "Authorization: Bearer <token>"
```

Expected: `{"enabled": false}`

### Method 3: Full Manifest Revert (Last resort — < 5 min)

Revert all Kubernetes manifests to the last known good commit:

```bash
# On the CI machine or local workstation
git checkout <last-good-commit> -- k8s/
kubectl apply -f k8s/staging/

# Verify
kubectl rollout status deployment/backend -n netrix-ai-staging --timeout=120s
kubectl rollout status deployment/frontend -n netrix-ai-staging --timeout=120s
```

---

## Post-Rollback Verification Checklist

| Check | Command / Action | Expected |
|-------|-----------------|----------|
| Pods running | `kubectl get pods -n netrix-ai-staging` | All pods `Running` |
| Backend health | `curl /api/health` | `{"status": "healthy"}` |
| Dark mode flag | `curl /api/settings/dark-mode` | `{"enabled": false}` |
| Frontend loads | `curl -I https://frontend-staging.example.com/` | `HTTP/1.1 200 OK` |
| Theme toggle works | Open browser, toggle theme, refresh | Theme persists |

---

## Communication

After rollback:

1. Post incident summary in #platform-alerts
2. Tag the release as `rollback-staging-<date>`
3. Create a post-mortem issue with root cause and action items
4. Notify stakeholders in the #staging-deployments channel

---

## Escalation

If rollback does not resolve the issue within 5 minutes:

1. Page the on-call platform engineer
2. Scale down staging: `kubectl scale deployment backend --replicas=0 -n netrix-ai-staging`
3. Investigate in a separate debug namespace
