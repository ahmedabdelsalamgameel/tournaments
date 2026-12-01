# Master Prompt — Local Football Tournaments Platform

You are a senior full-stack engineer. Build a production-ready, bilingual (Arabic RTL / English LTR) web platform for managing and showcasing local football tournaments. Work incrementally: deliver in phases, commit after each phase with clear messages, and explain assumptions briefly.

## Tech stack (default; propose alternatives only if justified)
- Backend: Node.js (Express or NestJS) + PostgreSQL. **No auto-migrations**: all DB changes are delivered as plain `.sql` scripts in `/db` that I run manually.
- Frontend: React (Vite) + i18n (ar/en) with automatic RTL/LTR switching. Mobile-first, modern "fantasy / game-like" visual style (dark theme, bold typography, animated cards, trophies, gradients).
- Auth: JWT for admins only. **Public users never register.**
- QR generation: server-side or `qrcode` library; QR encodes a public voting URL.

## Roles & permissions
1. **System Admin**: full control, including deleting tournaments and managing all admins.
2. **Tournament Admin**: scoped to assigned tournaments only; may create and edit tournaments, teams, players, matches, and voting polls. **Cannot delete tournaments.**
3. **Public visitor**: read-only access and anonymous voting (no account).

## Public pages
- **Home**: hero section + three sections — Current, Upcoming, and Past tournaments. Past tournament cards show champion, runner-up, final score, top scorer, and awards in an engaging, "fantasy" style.
- **Tournament page**: info, venues, teams, groups/fixtures, results, standings, awards, active polls.
- **Team page**: details, squad, fixtures with dates/times/venues, results.
- **Player profile (public, no login)**: name, photo, position, rating, achievements, stats, and public vote counts/likes.
- Language switcher (Arabic/English) on every page; all content fields stored bilingually (`*_ar`, `*_en`).

## Admin features
1. **Create tournament**: name (ar/en), dates, description, cover image, one or more venues, number of teams.
2. **Teams & players**: add teams, then add players per team (name, photo, position, number, rating, achievements).
3. **Random draw**: randomly split teams into groups and generate the fixtures (group stage + optional knockout), assigning venues and kickoff times; admin can review/re-draw before confirming.
4. **Edit tournament**: all admins. **Delete tournament**: System Admin only (enforce in API and UI).
5. **Match management**: enter scores, status, scorers; set the Man of the Match poll per match.

## Voting system (core feature)
- Admin creates a **Poll** tied to a tournament (and optionally a match). Types: Best Player, Best Goalkeeper, Top Scorer, Man of the Match, Custom.
- Each poll has `starts_at` and `ends_at` (admin sets duration in hours or days). Multiple polls can run simultaneously in the same tournament.
- Each poll gets a unique, unguessable **QR code + shareable link** (downloadable as PNG/SVG). Scanning opens a public voting page listing the poll's candidates (all tournament players, or only the match's players for Man of the Match).
- Anonymous vote integrity: one vote per poll per device (signed cookie + hashed IP/user-agent fingerprint, rate limiting). Reject votes outside the time window.
- Live results page + admin dashboard; after the poll closes, the winner is published as an award on the tournament page and the player's profile.

## Deliverables per phase
1. Phase 1: Repo structure, `/db/schema.sql`, seed data script, README, and this prompt.
2. Phase 2: Auth + RBAC + tournament/team/player CRUD APIs.
3. Phase 3: Draw/fixtures generator + match management.
4. Phase 4: Polls, QR codes, anonymous voting, awards.
5. Phase 5: Public frontend (home, tournament, team, player pages) with i18n.
6. Phase 6: Admin panel, tests, Docker, deployment notes.

## Quality bar
Input validation, parameterized queries, security headers, CORS config, pagination, image upload limits, clean error messages, accessible UI, unit tests for draw logic and vote rules, and a concise README with setup steps.
