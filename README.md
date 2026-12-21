# Agri Exam Hub

A clean, mobile-friendly mock exam platform designed for daily 100-question admission test practice — starting with **Agri Cluster Admission Test 2025–26 (Set G)**.

## Features

- **Focused Start Page** with a centered **Start Exam** button (plus automatic set picker once Day 2+ sets are added)
- **Sticky Countdown Timer** (`60:00`) pinned cleanly to the top even while scrolling
- **Standard Agri Cluster Scoring**: `+1` correct, `−0.25` wrong, `0` skipped
- **Zero Spoilers During Exam**: Explanations stay hidden until you submit
- **Post-Exam Scorecard**: Shows total score (with negative marking), correct, wrong, skipped, accuracy %, time taken, and subject-wise breakdown
- **View Explanations** button with filters (`All / Wrong / Skipped / Correct` + subject tabs)
- **Clear & Reset** button with native confirmation dialog to retake from scratch
- **KaTeX Math & Chemistry Rendering** for textbook-quality integrals, fractions, limits, and ions
- **Inline Theme-Aware SVG Graph** for **Q55** (ideal gas graphs)
- **Multi-Answer Support**: Handles **Q28** (`b` or `c`) and **Q85** (all options) automatically
- **Warm Academic Calm** light & dark themes, auto-save on refresh

## Adding a New Day's Set

1. Drop the new JSON file into `sets/` (matching `sets/agri-2025-26-set-g.json`).
2. Add one entry to `sets/manifest.json`.
3. Push to GitHub — **Vercel** or **GitHub Pages** updates automatically.

## Local Preview

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.
