# SmartCampus SQMS — 10-Day Comprehensive Simulation & QA Master Report

- **Executed At:** 2026-12-29T14:54:14.277Z
- **Total Test Cases:** 22 (Passed: 20, Failed: 1, Not Tested: 1)
- **Total Isolated API Requests:** 919 | **p50:** 23ms | **p95:** 641ms | **p99:** 790ms
- **Socket.IO Events Observed:** Admin=1810, Student=895

## Daily Summary (Days 1–10)

| Day | Mode | Students | Tests | Passed | Failed | Not Tested |
|---:|---|---:|---:|---:|---:|---:|
| Day 1 | AUTOMATIC | 200 | 4 | 4 | 0 | 0 |
| Day 2 | MANUAL | 155 | 3 | 3 | 0 | 0 |
| Day 3 | AUTOMATIC | 200 | 4 | 4 | 0 | 0 |
| Day 4 | MANUAL | 100 | 2 | 2 | 0 | 0 |
| Day 5 | AUTOMATIC | 100 | 1 | 1 | 0 | 0 |
| Day 6 | MANUAL | 100 | 1 | 1 | 0 | 0 |
| Day 7 | AUTOMATIC | 100 | 2 | 1 | 0 | 1 |
| Day 8 | MANUAL | 100 | 1 | 1 | 0 | 0 |
| Day 9 | AUTOMATIC | 100 | 1 | 1 | 0 | 0 |
| Day 10 | REGRESSION | 100 | 3 | 2 | 1 | 0 |

## Bugs & Findings Discovered

- **DISC-01 (Medium):** [Autonomous] Student name accepts raw HTML/script chars in backend POST /api/tokens — Actual: `Backend accepted raw script string "<script>alert(1)</script>" (HTTP 201)` | Root Cause: Frontend StudentJoinQueue strips non-alphabet characters, but backend createToken() only checks cleanName.length === 0. | Suggested Fix: Enforce alphabetical/safe character validation or HTML sanitization inside server/store.js createToken().

## Detailed Test Results

| ID | Day | Scenario | Status | Actual Result |
|---|---:|---|---|---|
| D1-T01 | 1 | Empty active queue auto-calls first token immediately | **PASS** | status=serving |
| D1-T02 | 1 | Mid-day Pause freezes active queue without losing serving token | **PASS** | status=paused, serving=1 |
| D1-T03 | 1 | 200 virtual students processed with single serving-token invariant | **PASS** | created=200, serving=1, completed=100, cancelled=5 |
| D1-T04 | 1 | Scheduled closing automatically closes counter in Auto Mode | **PASS** | status=closed |
| D2-T01 | 2 | Manual Open Counter immediately calls first pre-open waiting token | **PASS** | counter=active, f1=serving |
| D2-T02 | 2 | Manual Next -> Previous restores F-001 to serving and F-002 to waiting | **PASS** | f1=serving, f2=waiting |
| D2-T03 | 2 | Manual Close blocks new token creation | **PASS** | HTTP 400 |
| D3-BURST-20 | 3 | 20 simultaneous token requests: unique IDs & single serving token | **PASS** | ok=20, uniqueIds=20, serving=1 |
| D3-BURST-50 | 3 | 50 simultaneous token requests: unique IDs & single serving token | **PASS** | ok=50, uniqueIds=50, serving=1 |
| D3-BURST-100 | 3 | 100 simultaneous token requests: unique IDs & single serving token | **PASS** | ok=100, uniqueIds=100, serving=1 |
| D3-BURST-200 | 3 | 200 simultaneous token requests: unique IDs & single serving token | **PASS** | ok=200, uniqueIds=200, serving=1 |
| D4-T01 | 4 | Late manual start (+20m): waitingForAdmin=true & ETAs include 20m delay | **PASS** | waitingForAdmin=true, t1=20m, t2=24m |
| D4-T02 | 4 | Server restart preserves waiting tokens & delayed ETA state | **PASS** | tokens=5, waitingForAdmin=true |
| D5-T01 | 5 | Auto Calling does NOT advance while counter is PAUSED (6s wait on 5s interval) | **PASS** | serving=F-001 |
| D6-T01 | 6 | Next->Next->Prev->Prev->Prev(boundary)->Next preserves single serving token | **PASS** | boundary=F-001, afterNext=F-002 |
| D7-T01 | 7 | Cancelled token moves to Deleted History with statusAtDeletion & ID not reused | **PASS** | histMatch=true, t3Id=F-003 |
| D7-T02 | 7 | Queue-wide admin announcement & persistent notification inbox check | **NOT TESTED** | NOT IMPLEMENTED: No dedicated /api/notifications or admin announcement broadcast endpoint exists; notifications are status banners/toasts. |
| D8-T01 | 8 | Auth enforcement, invalid login 401, protected route 401 & profile persistence | **PASS** | badLogin=401, unauthReset=401, profUpd=200 |
| D9-T01 | 9 | Student disconnect -> REST recovery -> Socket.IO reconnect receives new events | **PASS** | recoveredTokens=4, eventsAfterReconnect=1 |
| DISC-01 | 10 | [Autonomous] Student name accepts raw HTML/script chars in backend POST /api/tokens | **FAIL** | Backend accepted raw script string "<script>alert(1)</script>" (HTTP 201) |
| DISC-02 | 10 | [Autonomous] Simultaneous dual-admin Next button clicks maintain single serving token | **PASS** | servingCount=1 |
| D10-UI-01 | 10 | Live Frontend /join read-only Playwright render verification | **PASS** | title="SmartCampus — Queue Management System", errors=0 |